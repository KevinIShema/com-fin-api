import { ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { PolicyService } from '../policy/policy.service';
import { MeetingRepository } from '../meetings/repositories/meeting.repository';
import { NotificationsService } from '../notifications/notifications.service';
import type { LoanEnforcementAction, LoansModulePolicy } from '../policy/domain/policy.types';
import type { CreateObligationInput, MemberObligationRecord } from './domain/obligation.types';
import { ObligationRepository, type ListObligationsFilter } from './repositories/obligation.repository';

const MS_PER_DAY = 24 * 60 * 60 * 1000;
const tierKeyOf = (tier: LoanEnforcementAction): string => `${tier.action}@${tier.afterDays}`;

export interface CallerContext {
  userId: string;
  membershipId: string;
  roleKey: string;
}

export interface ObligationView {
  id: string;
  orgId: string;
  membershipId: string;
  obligationType: string;
  sourceType: string;
  sourceId: string | null;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  status: string;
  description: string | null;
  paidTransactionId: string | null;
  createdAt: string;
}

@Injectable()
export class ObligationsService {
  private readonly logger = new Logger(ObligationsService.name);

  constructor(
    private readonly repository: ObligationRepository,
    private readonly policyService: PolicyService,
    private readonly meetingRepository: MeetingRepository,
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
    private readonly notificationsService: NotificationsService,
  ) {}

  async list(orgId: string, caller: CallerContext, filter: Omit<ListObligationsFilter, 'membershipId'> & { membershipId?: string }) {
    const membershipId = caller.roleKey === 'member' ? caller.membershipId : filter.membershipId;
    const { items, total } = await this.repository.list(orgId, {
      ...filter,
      membershipId,
    });
    return { items: items.map((item) => this.toView(item)), total };
  }

  async get(orgId: string, caller: CallerContext, id: string): Promise<ObligationView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    return this.toView(record);
  }

  async assess(orgId: string, input: CreateObligationInput): Promise<ObligationView> {
    if (input.sourceId) {
      const existing = await this.repository.findExisting(
        orgId,
        input.membershipId,
        input.sourceType,
        input.sourceId,
        input.obligationType,
      );
      if (existing) return this.toView(existing);
    }
    const record = await this.repository.create(orgId, input);
    return this.toView(record);
  }

  async waive(orgId: string, caller: CallerContext, id: string): Promise<ObligationView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    if (record.status === 'paid' || record.status === 'waived') {
      throw new ConflictException('Obligation is already closed.');
    }
    const updated = await this.repository.markWaived(orgId, id, caller.userId);
    return this.toView(updated);
  }

  async unwaive(orgId: string, caller: CallerContext, id: string): Promise<ObligationView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    if (record.status !== 'waived') {
      throw new ConflictException('Only waived obligations can be unwaived.');
    }
    if (record.paidAmount >= record.amount) {
      throw new ConflictException('This obligation is already fully paid.');
    }
    const isOverdue = Boolean(record.dueDate && record.dueDate.getTime() < Date.now());
    const updated = await this.repository.markUnwaived(record.id, isOverdue ? 'overdue' : 'pending');
    return this.toView(updated);
  }

  async listInstallmentsForLoan(orgId: string, membershipId: string, loanApplicationId: string): Promise<ObligationView[]> {
    const items = await this.repository.listInstallmentsForLoan(orgId, membershipId, loanApplicationId);
    return items.map((item) => this.toView(item));
  }

  async collect(orgId: string, caller: CallerContext, id: string, idempotencyKey: string): Promise<ObligationView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    if (record.status === 'paid') {
      if (record.paidTransactionId) return this.toView(record);
      throw new ConflictException('Obligation already marked paid.');
    }
    if (record.status === 'waived') {
      throw new ConflictException('Waived obligations cannot be collected.');
    }

    // Collecting pays off whatever's left, not the full original amount — a
    // loan installment may already carry partial progress from a verified
    // repayment (see ObligationsService.applyLoanRepayment).
    const remaining = record.amount - record.paidAmount;

    const [savingsAccount, feeIncome] = await Promise.all([
      this.accountService.ensureMemberSavingsAccount(orgId, record.membershipId),
      this.accountService.ensureOrgLevelAccount(orgId, 'organisation_fee_income'),
    ]);

    const posted = await this.ledgerService.postTransaction({
      orgId,
      transactionType: 'fee',
      description: record.description ?? `Obligation ${record.obligationType}`,
      idempotencyKey,
      initiatedBy: caller.userId,
      legs: [
        { accountId: savingsAccount.id, direction: 'debit', amount: remaining },
        { accountId: feeIncome.id, direction: 'credit', amount: remaining },
      ],
    });

    const updated = await this.repository.markPaid(orgId, id, posted.id, record.amount);
    return this.toView(updated);
  }

  /**
   * Loan installments get the org's configured grace period before flipping to
   * overdue (policy.schedule.graceDays); every other obligation type (meeting
   * fines, contribution penalties, late fees) has none — grace is a loans-only
   * concept in the current policy model.
   */
  async markOverdue(orgId: string): Promise<{ updated: number }> {
    const now = new Date();
    const loansPolicy = await this.policyService.getLoansPolicy(orgId);
    const graceCutoff = new Date(now.getTime() - loansPolicy.schedule.graceDays * MS_PER_DAY);
    const [loanInstallmentsUpdated, othersUpdated] = await Promise.all([
      this.repository.markOverdue(orgId, graceCutoff, 'loan_installment'),
      this.repository.markOverdue(orgId, now, undefined, 'loan_installment'),
    ]);
    return { updated: loanInstallmentsUpdated + othersUpdated };
  }

  /** Days overdue on the member's oldest open loan installment, or 0 if none — used to gate new loan applications against the policy's block_new_loan tier. */
  async getMaxLoanOverdueDays(orgId: string, membershipId: string): Promise<number> {
    const dueDate = await this.repository.findOldestOpenLoanInstallmentDueDate(orgId, membershipId);
    if (!dueDate) return 0;
    return Math.max(0, Math.floor((Date.now() - dueDate.getTime()) / MS_PER_DAY));
  }

  /**
   * Applies a verified loan repayment against the member's installment
   * schedule for that loan, oldest due date first (a "waterfall"). A
   * repayment rarely matches an installment's amount exactly — this is what
   * lets someone repay a 50,000 loan in irregular chunks (4,000 today, 5,000
   * next week) and have each chunk show up as real progress on the schedule
   * instead of the schedule staying stuck at "pending" until some payment
   * happens to land on an exact installment amount.
   */
  async applyLoanRepayment(orgId: string, membershipId: string, loanApplicationId: string, amount: number): Promise<void> {
    const installments = await this.repository.listOpenInstallmentsForLoan(orgId, membershipId, loanApplicationId);
    let remaining = BigInt(amount);
    for (const installment of installments) {
      if (remaining <= 0n) break;
      const outstanding = installment.amount - installment.paidAmount;
      if (outstanding <= 0n) continue;
      const toApply = remaining < outstanding ? remaining : outstanding;
      await this.repository.applyPayment(installment.id, toApply);
      remaining -= toApply;
    }
    // Any leftover (repayment exceeds every open installment, e.g. paying
    // off the tail end of the loan) is intentionally not tracked further —
    // the ledger's member_loan account balance remains the source of truth
    // for total outstanding debt regardless of how it maps onto individual
    // installments.
  }

  /**
   * The loan-overdue enforcement ladder for one org: for every open loan
   * installment past its due date, fires each configured tier
   * (notify_member / assess_late_fee) whose `afterDays` threshold has been
   * reached and hasn't already fired for that installment.
   * `block_new_loan` tiers are deliberately not acted on here — that's
   * enforced live, at loan-application time, from the same overdue-days
   * calculation (see LoanApplicationsService.create / getMaxLoanOverdueDays)
   * rather than from any state this cron would need to write.
   */
  async runLoanOverdueEnforcementForOrg(orgId: string): Promise<{ notified: number; feesAssessed: number }> {
    const now = new Date();
    const [policy, installments] = await Promise.all([
      this.policyService.getLoansPolicy(orgId),
      this.repository.listOverdueLoanInstallments(orgId, now),
    ]);

    let notified = 0;
    let feesAssessed = 0;

    for (const installment of installments) {
      if (!installment.dueDate) continue;
      const daysOverdue = Math.floor((now.getTime() - installment.dueDate.getTime()) / MS_PER_DAY);
      const firedTiers = Array.isArray(installment.policySnapshot?.firedTiers)
        ? (installment.policySnapshot!.firedTiers as string[])
        : [];

      for (const tier of policy.enforcement.overdueActions) {
        if (tier.action === 'block_new_loan') continue;
        if (daysOverdue < tier.afterDays) continue;
        const tierKey = tierKeyOf(tier);
        if (firedTiers.includes(tierKey)) continue;

        if (tier.action === 'notify_member') {
          await this.notificationsService.deliver(
            orgId,
            installment.membershipId,
            'loan_overdue',
            'Loan repayment overdue',
            installment.description
              ? `${installment.description} is ${daysOverdue} day(s) overdue.`
              : `A loan repayment is ${daysOverdue} day(s) overdue.`,
          );
          await this.repository.recordFiredTier(installment.id, tierKey);
          notified += 1;
        } else if (tier.action === 'assess_late_fee' && tier.amount) {
          // Deliberately repository.create(), not this.assess(): assess()'s
          // built-in dedup keys only on (sourceType, sourceId, obligationType)
          // with no tier granularity, so a second later-tier fee on the same
          // installment would collide with the first and silently vanish.
          // firedTiers (checked above) is this method's own, tier-aware dedup.
          await this.repository.create(orgId, {
            membershipId: installment.membershipId,
            obligationType: 'late_fee',
            sourceType: 'loan_installment_tier',
            sourceId: installment.id,
            amount: tier.amount,
            description: `Late fee — loan installment ${daysOverdue} day(s) overdue`,
            policySnapshot: { tier, installmentId: installment.id },
          });
          await this.repository.recordFiredTier(installment.id, tierKey);
          feesAssessed += 1;
        }
      }
    }

    if (notified > 0 || feesAssessed > 0) {
      this.logger.log(`Loan overdue enforcement for org ${orgId}: ${notified} notified, ${feesAssessed} fee(s) assessed.`);
    }
    return { notified, feesAssessed };
  }

  /** Refreshes overdue statuses, then runs the enforcement ladder — the full unit of work for one org, shared by the daily cron and the manual "run now" endpoint. */
  async runLoanOverdueEnforcement(orgId: string): Promise<{ notified: number; feesAssessed: number }> {
    await this.markOverdue(orgId);
    return this.runLoanOverdueEnforcementForOrg(orgId);
  }

  async assessMeetingFines(orgId: string, meetingId: string): Promise<number> {
    const policy = await this.policyService.getMeetingsPolicy(orgId);
    if (!policy.fines.enabled || !policy.fines.autoAssessOnFinalize) return 0;

    const attendance = await this.meetingRepository.listAttendance(orgId, meetingId);
    let created = 0;
    for (const row of attendance) {
      if (policy.fines.excusedExempt && row.status === 'excused') continue;
      const rule = policy.fines.rules.find((r) => r.trigger === row.status);
      if (!rule) continue;
      await this.assess(orgId, {
        membershipId: row.membershipId,
        obligationType: 'meeting_fine',
        sourceType: 'meeting',
        sourceId: meetingId,
        amount: rule.amount,
        description: `Meeting fine (${row.status})`,
        policySnapshot: { rule, policy: policy.fines },
      });
      created += 1;
    }
    return created;
  }

  generateLoanInstallments(
    _orgId: string,
    membershipId: string,
    loanApplicationId: string,
    principal: number,
    interestRate: number,
    termMonths: number,
    policy: LoansModulePolicy,
  ): CreateObligationInput[] {
    const totalProfit = Math.round(principal * interestRate);
    const totalDue = principal + totalProfit;
    const perInstallment = Math.floor(totalDue / termMonths);
    const remainder = totalDue - perInstallment * termMonths;
    const installments: CreateObligationInput[] = [];
    const start = new Date();

    for (let i = 0; i < termMonths; i += 1) {
      const due = new Date(start);
      due.setMonth(due.getMonth() + i + 1);
      installments.push({
        membershipId,
        obligationType: 'loan_installment',
        sourceType: 'loan_application',
        sourceId: loanApplicationId,
        amount: perInstallment + (i === termMonths - 1 ? remainder : 0),
        dueDate: due,
        description: `Loan installment ${i + 1} of ${termMonths}`,
        policySnapshot: { interestRate, termMonths, installment: i + 1, policy: policy.schedule },
      });
    }
    return installments;
  }

  async createLoanInstallments(
    orgId: string,
    membershipId: string,
    loanApplicationId: string,
    principal: number,
    interestRate: number,
    termMonths: number,
  ): Promise<number> {
    const policy = await this.policyService.getLoansPolicy(orgId);
    const inputs = this.generateLoanInstallments(
      orgId,
      membershipId,
      loanApplicationId,
      principal,
      interestRate,
      termMonths,
      policy,
    );
    // Deliberately repository.create(), not this.assess(): every installment
    // for this loan shares the same (sourceType, sourceId, obligationType) —
    // they're only distinguished by amount/dueDate — so assess()'s dedup
    // (keyed on exactly that triple) would treat installment 2 through N as
    // duplicates of installment 1 and silently skip creating them. approve()
    // only calls this once per successful approval, so no dedup is needed.
    for (const input of inputs) {
      await this.repository.create(orgId, input);
    }
    return inputs.length;
  }

  async dashboardStats(orgId: string) {
    const [openCount, overdueCount, openAmount] = await Promise.all([
      this.repository.countByStatus(orgId, ['pending', 'overdue']),
      this.repository.countByStatus(orgId, 'overdue'),
      this.repository.sumOpenAmount(orgId),
    ]);
    return {
      openObligationsCount: openCount,
      overdueObligationsCount: overdueCount,
      outstandingObligationsTotal: bigintToSafeNumber(openAmount),
    };
  }

  private async findOwnedOrThrow(orgId: string, caller: CallerContext, id: string): Promise<MemberObligationRecord> {
    const record = await this.repository.findById(orgId, id);
    if (!record || (caller.roleKey === 'member' && record.membershipId !== caller.membershipId)) {
      throw new NotFoundException('Obligation not found.');
    }
    return record;
  }

  toView(record: MemberObligationRecord): ObligationView {
    return {
      id: record.id,
      orgId: record.orgId,
      membershipId: record.membershipId,
      obligationType: record.obligationType,
      sourceType: record.sourceType,
      sourceId: record.sourceId,
      amount: bigintToSafeNumber(record.amount),
      paidAmount: bigintToSafeNumber(record.paidAmount),
      remainingAmount: bigintToSafeNumber(record.amount - record.paidAmount),
      dueDate: record.dueDate?.toISOString() ?? null,
      status: record.status,
      description: record.description,
      paidTransactionId: record.paidTransactionId,
      createdAt: record.createdAt.toISOString(),
    };
  }
}
