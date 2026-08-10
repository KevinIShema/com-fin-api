import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { PolicyService } from '../policy/policy.service';
import { MeetingRepository } from '../meetings/repositories/meeting.repository';
import type { LoansModulePolicy } from '../policy/domain/policy.types';
import type { CreateObligationInput, MemberObligationRecord } from './domain/obligation.types';
import { ObligationRepository, type ListObligationsFilter } from './repositories/obligation.repository';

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
  dueDate: string | null;
  status: string;
  description: string | null;
  paidTransactionId: string | null;
  createdAt: string;
}

@Injectable()
export class ObligationsService {
  constructor(
    private readonly repository: ObligationRepository,
    private readonly policyService: PolicyService,
    private readonly meetingRepository: MeetingRepository,
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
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

  async collect(orgId: string, caller: CallerContext, id: string, idempotencyKey: string): Promise<ObligationView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    if (record.status === 'paid') {
      if (record.paidTransactionId) return this.toView(record);
      throw new ConflictException('Obligation already marked paid.');
    }
    if (record.status === 'waived') {
      throw new ConflictException('Waived obligations cannot be collected.');
    }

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
        { accountId: savingsAccount.id, direction: 'debit', amount: record.amount },
        { accountId: feeIncome.id, direction: 'credit', amount: record.amount },
      ],
    });

    const updated = await this.repository.markPaid(orgId, id, posted.id);
    return this.toView(updated);
  }

  async markOverdue(orgId: string): Promise<{ updated: number }> {
    const updated = await this.repository.markOverdue(orgId, new Date());
    return { updated };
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
    for (const input of inputs) {
      await this.assess(orgId, input);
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
      dueDate: record.dueDate?.toISOString() ?? null,
      status: record.status,
      description: record.description,
      paidTransactionId: record.paidTransactionId,
      createdAt: record.createdAt.toISOString(),
    };
  }
}
