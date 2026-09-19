import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import type { LoanApplicationOutcomeEvent } from '../notifications/notification-events.listener';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { ObligationsService } from '../obligations/obligations.service';
import { PolicyService } from '../policy/policy.service';
import type { LoansModulePolicy } from '../policy/domain/policy.types';
import { LoanApplicationRepository, type ListLoanApplicationsFilter } from './repositories/loan-application.repository';
import { LoanApplicationCommentRepository } from './repositories/loan-application-comment.repository';
import { LoanApplicationVoteRepository } from './repositories/loan-application-vote.repository';
import {
  InsufficientOrgFundsError,
  LoanApplicationNotFoundError,
  LoanApplicationNotPendingError,
  LoanNotAwaitingDisbursementError,
  LoanVotingNotEnabledError,
  MemberAlreadyHasOutstandingLoanError,
  MemberBlockedFromNewLoansError,
  StaffCannotSubmitLoanApplicationError,
} from './domain/loan-application.errors';
import type {
  LoanApplicationCommentRecord,
  LoanApplicationRecord,
  VoteDecision,
} from './domain/loan-application.types';

export interface CallerContext {
  userId: string;
  membershipId: string;
  roleKey: string;
}

export interface CreateLoanApplicationInput {
  requestedAmount: number;
  purpose: string;
  interestRate?: number;
  termMonths?: number;
}

export interface LoanApplicationView {
  id: string;
  orgId: string;
  membershipId: string;
  requestedAmount: number;
  purpose: string;
  interestRate: number | null;
  termMonths: number | null;
  status: string;
  requiredApprovals: number | null;
  eligibleVoterCount: number | null;
  decisionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  transactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoanVoteStateView {
  mode: 'single' | 'quorum' | 'unanimous';
  /** Approve votes needed to reach 'approved' — null until the first vote / for single mode. */
  requiredApprovals: number | null;
  eligibleVoterCount: number | null;
  approvals: number;
  rejections: number;
  /** The requesting staff member's own current vote, if any. */
  myVote: VoteDecision | null;
  /** Per-voter detail — shown to staff only (borrowers see counts). */
  voters: { voterUserId: string; decision: VoteDecision; note: string | null; at: Date }[];
}

export interface IssuedLoanInstallmentView {
  id: string;
  amount: number;
  paidAmount: number;
  remainingAmount: number;
  dueDate: string | null;
  status: string;
  description: string | null;
}

export interface IssuedLoanRepaymentView {
  id: string;
  amount: number;
  method: string;
  reference: string | null;
  status: string;
  recordedAt: Date;
  verifiedAt: Date | null;
}

export interface IssuedLoanStatusView {
  disbursedAmount: number;
  disbursedAt: Date | null;
  interestRate: number | null;
  termMonths: number | null;
  totalDue: number;
  totalRepaid: number;
  remainingAmount: number;
  nextDueDate: string | null;
  overdueInstallmentsCount: number;
  loanAccountNumber: string | null;
  loanAccountBalance: number;
  installments: IssuedLoanInstallmentView[];
  repayments: IssuedLoanRepaymentView[];
}

export interface LoanApplicationDetailView extends LoanApplicationView {
  comments: { id: string; authorUserId: string; body: string; createdAt: Date }[];
  creditSummary: {
    savingsBalance: number;
    memberSinceDays: number;
    verifiedContributionsCount: number;
    rejectedContributionsCount: number;
  };
  eligibility: LoanEligibilityView;
  voteState: LoanVoteStateView;
  issuedLoan: IssuedLoanStatusView | null;
}

export type EligibilitySignalType =
  | 'min_savings_balance'
  | 'min_membership_duration'
  | 'max_loan_multiple_of_savings'
  | 'no_overdue_installment';

export interface EligibilitySignal {
  type: EligibilitySignalType;
  passed: boolean;
  minBalance?: number;
  currentBalance?: number;
  minDays?: number;
  currentDays?: number;
  multiple?: number;
  maxRecommendedAmount?: number;
  overdueDays?: number;
  blockAfterDays?: number;
}

export interface LoanEligibilityView {
  signals: EligibilitySignal[];
  maxRecommendedAmount: number | null;
}

@Injectable()
export class LoanApplicationsService {
  constructor(
    private readonly repository: LoanApplicationRepository,
    private readonly commentRepository: LoanApplicationCommentRepository,
    private readonly voteRepository: LoanApplicationVoteRepository,
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
    private readonly obligationsService: ObligationsService,
    private readonly policyService: PolicyService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  private emitOutcome(event: LoanApplicationOutcomeEvent): void {
    this.eventEmitter.emit(EVENT_NAMES.LOAN_APPLICATION_OUTCOME, event);
  }

  async list(
    orgId: string,
    caller: CallerContext,
    filter: Omit<ListLoanApplicationsFilter, 'membershipId' | 'awaitingMyVoteUserId'> & {
      awaitingMyVote?: boolean;
      membershipId?: string;
    },
  ): Promise<{ items: LoanApplicationView[]; total: number }> {
    const { awaitingMyVote, membershipId, ...rest } = filter;
    const { items, total } = await this.repository.list(orgId, {
      ...rest,
      membershipId: caller.roleKey === 'member' ? caller.membershipId : membershipId,
      awaitingMyVoteUserId: awaitingMyVote && caller.roleKey !== 'member' ? caller.userId : undefined,
    });
    return { items: items.map(this.toView), total };
  }

  async get(orgId: string, caller: CallerContext, id: string): Promise<LoanApplicationDetailView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    const [comments, creditSummary, eligibility, voteState, issuedLoan] = await Promise.all([
      this.commentRepository.listForApplication(orgId, id),
      this.buildCreditSummary(orgId, record.membershipId),
      this.getEligibility(orgId, record.membershipId),
      this.buildVoteState(orgId, record, caller),
      this.buildIssuedLoan(orgId, record),
    ]);
    return {
      ...this.toView(record),
      comments: comments.map(this.toCommentView),
      creditSummary,
      eligibility,
      voteState,
      issuedLoan,
    };
  }

  private async buildVoteState(
    orgId: string,
    record: LoanApplicationRecord,
    caller: CallerContext,
  ): Promise<LoanVoteStateView> {
    const mode = (await this.policyService.getLoansPolicy(orgId)).approval.mode;
    const isBorrower = caller.roleKey === 'member';
    const votes = mode === 'single' ? [] : await this.voteRepository.listForApplication(orgId, record.id);
    return {
      mode,
      requiredApprovals: record.requiredApprovals,
      eligibleVoterCount: record.eligibleVoterCount,
      approvals: votes.filter((v) => v.decision === 'approve').length,
      rejections: votes.filter((v) => v.decision === 'reject').length,
      myVote: votes.find((v) => v.voterUserId === caller.userId)?.decision ?? null,
      // Borrowers see counts only, never who voted how.
      voters: isBorrower
        ? []
        : votes.map((v) => ({ voterUserId: v.voterUserId, decision: v.decision, note: v.note, at: v.createdAt })),
    };
  }

  /**
   * Soft-warning-only eligibility signals — never a create() gate (per the
   * user's explicit direction, same philosophy as buildCreditSummary). Used
   * both for the member's pre-submission preview and the staff detail view.
   */
  async getEligibility(orgId: string, membershipId: string): Promise<LoanEligibilityView> {
    const [loansPolicy, savingsAccount, joinedAt, overdueDays] = await Promise.all([
      this.policyService.getLoansPolicy(orgId),
      this.accountService.ensureMemberSavingsAccount(orgId, membershipId),
      this.repository.findMembershipJoinedAt(membershipId),
      this.obligationsService.getMaxLoanOverdueDays(orgId, membershipId),
    ]);
    const savingsBalance = bigintToSafeNumber(await this.accountService.getBalance(orgId, savingsAccount.id));
    const memberSinceDays = joinedAt ? Math.floor((Date.now() - joinedAt.getTime()) / (24 * 60 * 60 * 1000)) : 0;

    const signals: EligibilitySignal[] = [];
    let maxRecommendedAmount: number | null = null;

    for (const rule of loansPolicy.eligibility.rules) {
      if (rule.type === 'min_savings_balance') {
        signals.push({
          type: rule.type,
          passed: savingsBalance >= rule.minBalance,
          minBalance: rule.minBalance,
          currentBalance: savingsBalance,
        });
      } else if (rule.type === 'min_membership_duration') {
        signals.push({
          type: rule.type,
          passed: memberSinceDays >= rule.minDays,
          minDays: rule.minDays,
          currentDays: memberSinceDays,
        });
      } else if (rule.type === 'max_loan_multiple_of_savings') {
        maxRecommendedAmount = savingsBalance * rule.multiple;
        signals.push({
          type: rule.type,
          passed: true,
          multiple: rule.multiple,
          currentBalance: savingsBalance,
          maxRecommendedAmount,
        });
      }
    }

    const blockTier = loansPolicy.enforcement.overdueActions.find((tier) => tier.action === 'block_new_loan');
    if (blockTier) {
      signals.push({
        type: 'no_overdue_installment',
        passed: overdueDays < blockTier.afterDays,
        overdueDays,
        blockAfterDays: blockTier.afterDays,
      });
    }

    return { signals, maxRecommendedAmount };
  }

  /** Only a plain member can submit — see StaffCannotSubmitLoanApplicationError's doc comment. */
  async create(orgId: string, caller: CallerContext, input: CreateLoanApplicationInput): Promise<LoanApplicationView> {
    if (caller.roleKey !== 'member') {
      throw new StaffCannotSubmitLoanApplicationError();
    }

    // block_new_loan is computed live from overdue days rather than a stored
    // flag — see MemberBlockedFromNewLoansError's doc comment.
    const loansPolicy = await this.policyService.getLoansPolicy(orgId);
    const blockTier = loansPolicy.enforcement.overdueActions.find((tier) => tier.action === 'block_new_loan');
    if (blockTier) {
      const overdueDays = await this.obligationsService.getMaxLoanOverdueDays(orgId, caller.membershipId);
      if (overdueDays >= blockTier.afterDays) {
        throw new MemberBlockedFromNewLoansError(blockTier.afterDays);
      }
    }

    const record = await this.repository.create({
      orgId,
      membershipId: caller.membershipId,
      requestedAmount: BigInt(input.requestedAmount),
      purpose: input.purpose,
      interestRate: input.interestRate,
      termMonths: input.termMonths,
    });
    return this.toView(record);
  }

  async addComment(orgId: string, caller: CallerContext, id: string, body: string): Promise<LoanApplicationCommentRecord> {
    await this.findOwnedOrThrow(orgId, caller, id);
    return this.commentRepository.create(orgId, id, caller.userId, body);
  }

  /**
   * Approval IS disbursement, in one step (plan decision): debit the member's
   * member_loan account, credit the org's organisation_cash — cash leaves the
   * org, the member's loan balance grows. Staff-only via RBAC (member never
   * has update:LoanApplication); no guarantor check, no automated credit-score
   * gate — the credit summary shown on GET :id is informational only.
   */
  /**
   * approval.mode = 'single': approve + disburse in one call (unchanged).
   * approval.mode = 'quorum' | 'unanimous': records the caller's approve vote
   * (see castVote); disbursement is a separate treasurer step.
   */
  async approve(orgId: string, caller: CallerContext, id: string, idempotencyKey: string, decisionReason?: string): Promise<LoanApplicationView> {
    const loansPolicy = await this.policyService.getLoansPolicy(orgId);
    if (loansPolicy.approval.mode !== 'single') {
      return this.castVote(orgId, caller, id, 'approve', decisionReason ?? null);
    }

    const application = await this.findOwnedOrThrow(orgId, caller, id);
    if (application.status !== 'pending') {
      // Same reasoning as PendingContributionsService.verify(): a same-key
      // retry of an already-completed approve() must replay, not 409.
      const existingTransaction = await this.ledgerService.findByIdempotencyKey(orgId, idempotencyKey);
      if (existingTransaction && existingTransaction.id === application.resultingTransactionId) {
        return this.toView(application);
      }
      throw new LoanApplicationNotPendingError(application.status);
    }

    return this.disburseLoan(orgId, application, loansPolicy, caller.userId, idempotencyKey, {
      status: 'approved',
      decisionReason,
    });
  }

  /**
   * Committee vote (quorum/unanimous). Records or updates the caller's vote
   * and, if a threshold is now met, transitions the application:
   *   approvals ≥ requiredApprovals  → 'approved' (awaiting disbursement)
   *   rejections ≥ requiredApprovals → 'rejected'
   * The electorate size and required count are snapshotted on the first vote.
   */
  async castVote(
    orgId: string,
    caller: CallerContext,
    id: string,
    decision: VoteDecision,
    note: string | null,
  ): Promise<LoanApplicationView> {
    const loansPolicy = await this.policyService.getLoansPolicy(orgId);
    if (loansPolicy.approval.mode === 'single') {
      throw new LoanVotingNotEnabledError();
    }

    const application = await this.findOwnedOrThrow(orgId, caller, id);
    if (application.status !== 'pending' && application.status !== 'under_review') {
      throw new LoanApplicationNotPendingError(application.status);
    }

    let requiredApprovals = application.requiredApprovals;
    if (requiredApprovals === null) {
      const eligibleVoterCount = Math.max(1, await this.repository.countActiveStaff(orgId));
      requiredApprovals =
        loansPolicy.approval.mode === 'unanimous'
          ? eligibleVoterCount
          : Math.min(Math.max(1, loansPolicy.approval.threshold), eligibleVoterCount);
      await this.repository.snapshotVoterRequirements(id, requiredApprovals, eligibleVoterCount);
    }

    await this.voteRepository.upsert(orgId, id, caller.userId, decision, note);
    const tally = await this.voteRepository.tally(orgId, id);

    if (tally.approvals >= requiredApprovals) {
      const updated = await this.repository.setStatus(id, 'approved', { reviewedByUserId: caller.userId });
      this.emitOutcome({ orgId, membershipId: application.membershipId, outcome: 'approved' });
      return this.toView(updated);
    }
    if (tally.rejections >= requiredApprovals) {
      const reason = note ?? 'Declined by the loan committee.';
      const updated = await this.repository.setStatus(id, 'rejected', {
        reviewedByUserId: caller.userId,
        decisionReason: reason,
      });
      this.emitOutcome({ orgId, membershipId: application.membershipId, outcome: 'rejected', reason });
      return this.toView(updated);
    }

    return this.toView(await this.findOwnedOrThrow(orgId, caller, id));
  }

  /**
   * Treasurer step for committee-approved loans: posts the disbursement
   * ledger transaction and creates the installment schedule. Only valid once
   * the application has reached 'approved'.
   */
  async disburse(orgId: string, caller: CallerContext, id: string, idempotencyKey: string): Promise<LoanApplicationView> {
    const application = await this.findOwnedOrThrow(orgId, caller, id);
    if (application.status === 'disbursed') {
      const existing = await this.ledgerService.findByIdempotencyKey(orgId, idempotencyKey);
      if (existing && existing.id === application.resultingTransactionId) return this.toView(application);
      throw new LoanApplicationNotPendingError(application.status);
    }
    if (application.status !== 'approved') {
      throw new LoanNotAwaitingDisbursementError(application.status);
    }

    const loansPolicy = await this.policyService.getLoansPolicy(orgId);
    return this.disburseLoan(orgId, application, loansPolicy, caller.userId, idempotencyKey, { status: 'disbursed' });
  }

  /**
   * Daily-cron entry point (also callable ad hoc): expire committee
   * applications still un-decided past approval.expiresAfterDays and notify
   * each borrower. No-op for single-approver orgs.
   */
  async expireStaleApplicationsForOrg(orgId: string): Promise<number> {
    const { approval } = await this.policyService.getLoansPolicy(orgId);
    if (approval.mode === 'single' || !approval.expiresAfterDays) return 0;

    const cutoff = new Date(Date.now() - approval.expiresAfterDays * 24 * 60 * 60 * 1000);
    const expired = await this.repository.expireStaleApplications(orgId, cutoff);
    for (const app of expired) {
      this.emitOutcome({ orgId, membershipId: app.membershipId, outcome: 'expired' });
    }
    return expired.length;
  }

  /** Shared disbursement mechanics for both the single-approver and committee paths. */
  private async disburseLoan(
    orgId: string,
    application: LoanApplicationRecord,
    loansPolicy: LoansModulePolicy,
    callerUserId: string,
    idempotencyKey: string,
    opts: { status: 'approved' | 'disbursed'; decisionReason?: string },
  ): Promise<LoanApplicationView> {
    const [loanAccount, cashAccount] = await Promise.all([
      this.accountService.ensureMemberLoanAccount(orgId, application.membershipId),
      this.accountService.ensureOrgLevelAccount(orgId, 'organisation_cash'),
    ]);

    // One active loan per membership for this pass — see
    // MemberAlreadyHasOutstandingLoanError's doc comment for why. member_loan
    // is debit-normal, so any nonzero balance here means a prior loan hasn't
    // been fully repaid yet.
    const outstandingBalance = await this.accountService.getBalance(orgId, loanAccount.id);
    if (outstandingBalance !== 0n) {
      throw new MemberAlreadyHasOutstandingLoanError();
    }

    // Solvency guard: a disbursement credits organisation_cash (debit-normal),
    // so it lowers the org's cash balance. Refuse to take it negative unless
    // the org has explicitly opted into overdraft lending.
    if (!loansPolicy.approval.allowOverdraft) {
      const orgCash = await this.accountService.getBalance(orgId, cashAccount.id);
      if (orgCash < application.requestedAmount) {
        throw new InsufficientOrgFundsError(orgCash, application.requestedAmount);
      }
    }

    const posted = await this.ledgerService.postTransaction({
      orgId,
      transactionType: 'loan_disbursement',
      description: `Loan disbursed for application ${application.id}`,
      idempotencyKey,
      initiatedBy: callerUserId,
      legs: [
        { accountId: loanAccount.id, direction: 'debit', amount: application.requestedAmount },
        { accountId: cashAccount.id, direction: 'credit', amount: application.requestedAmount },
      ],
    });

    const updated =
      opts.status === 'approved'
        ? await this.repository.markApproved(application.id, callerUserId, posted.id, opts.decisionReason)
        : await this.repository.setStatus(application.id, 'disbursed', { resultingTransactionId: posted.id });

    const principal = bigintToSafeNumber(application.requestedAmount);
    const interestRate = application.interestRate ?? loansPolicy.defaultInterestRate;
    const termMonths = application.termMonths ?? loansPolicy.defaultTermMonths;
    await this.obligationsService.createLoanInstallments(
      orgId,
      application.membershipId,
      application.id,
      principal,
      interestRate,
      termMonths,
    );

    this.emitOutcome({ orgId, membershipId: application.membershipId, outcome: 'disbursed', amount: principal });
    return this.toView(updated);
  }

  async reject(orgId: string, caller: CallerContext, id: string, decisionReason: string): Promise<LoanApplicationView> {
    const application = await this.findOwnedOrThrow(orgId, caller, id);
    // A committee application can still be hard-rejected by staff with
    // loan_application:update (org_admin/treasurer) — the stalemate escape
    // hatch — right up until it's disbursed.
    if (application.status !== 'pending' && application.status !== 'under_review') {
      throw new LoanApplicationNotPendingError(application.status);
    }
    const updated = await this.repository.markRejected(id, caller.userId, decisionReason);
    this.emitOutcome({ orgId, membershipId: application.membershipId, outcome: 'rejected', reason: decisionReason });
    return this.toView(updated);
  }

  private async buildCreditSummary(orgId: string, membershipId: string): Promise<LoanApplicationDetailView['creditSummary']> {
    const [account, joinedAt, verifiedCount, rejectedCount] = await Promise.all([
      this.accountService.ensureMemberSavingsAccount(orgId, membershipId),
      this.repository.findMembershipJoinedAt(membershipId),
      this.repository.countPaymentClaimsByStatus(membershipId, 'verified'),
      this.repository.countPaymentClaimsByStatus(membershipId, 'rejected'),
    ]);
    const balance = await this.accountService.getBalance(orgId, account.id);
    const memberSinceDays = joinedAt ? Math.floor((Date.now() - joinedAt.getTime()) / (24 * 60 * 60 * 1000)) : 0;
    return {
      savingsBalance: bigintToSafeNumber(balance),
      memberSinceDays,
      verifiedContributionsCount: verifiedCount,
      rejectedContributionsCount: rejectedCount,
    };
  }

  /**
   * Schedule, repayments, and remaining balance for a loan that has already
   * been paid out. Null until disbursement (or single-mode approve) has
   * created installments — staff still see the lifecycle/messages without it.
   */
  private async buildIssuedLoan(orgId: string, record: LoanApplicationRecord): Promise<IssuedLoanStatusView | null> {
    const [installments, repayments, loanAccount] = await Promise.all([
      this.obligationsService.listInstallmentsForLoan(orgId, record.membershipId, record.id),
      this.repository.listRepaymentsForApplication(orgId, record.id),
      this.accountService.findOwnedAccount(orgId, record.membershipId, 'member_loan'),
    ]);
    if (installments.length === 0 && !record.resultingTransactionId) return null;

    const totalDue = installments.reduce((sum, item) => sum + item.amount, 0);
    const totalRepaid = installments.reduce((sum, item) => sum + item.paidAmount, 0);
    const remainingAmount = installments
      .filter((item) => item.status === 'pending' || item.status === 'overdue')
      .reduce((sum, item) => sum + item.remainingAmount, 0);
    const nextOpen = installments.find((item) => item.status === 'pending' || item.status === 'overdue');
    const loanAccountBalance = loanAccount ? bigintToSafeNumber(await this.accountService.getBalance(orgId, loanAccount.id)) : 0;

    return {
      disbursedAmount: bigintToSafeNumber(record.requestedAmount),
      disbursedAt: record.reviewedAt,
      interestRate: record.interestRate,
      termMonths: record.termMonths,
      totalDue,
      totalRepaid,
      remainingAmount,
      nextDueDate: nextOpen?.dueDate ?? null,
      overdueInstallmentsCount: installments.filter((item) => item.status === 'overdue').length,
      loanAccountNumber: loanAccount?.accountNumber ?? null,
      loanAccountBalance,
      installments,
      repayments: repayments.map((row) => ({
        id: row.id,
        amount: bigintToSafeNumber(row.amount),
        method: row.method,
        reference: row.reference,
        status: row.status,
        recordedAt: row.createdAt,
        verifiedAt: row.reviewedAt,
      })),
    };
  }

  /** A member can never see/act on another membership's application — 404s rather than 403s to avoid confirming existence. */
  private async findOwnedOrThrow(orgId: string, caller: CallerContext, id: string): Promise<LoanApplicationRecord> {
    const record = await this.repository.findById(orgId, id);
    if (!record || (caller.roleKey === 'member' && record.membershipId !== caller.membershipId)) {
      throw new LoanApplicationNotFoundError();
    }
    return record;
  }

  private toView = (record: LoanApplicationRecord): LoanApplicationView => ({
    id: record.id,
    orgId: record.orgId,
    membershipId: record.membershipId,
    requestedAmount: bigintToSafeNumber(record.requestedAmount),
    purpose: record.purpose,
    interestRate: record.interestRate,
    termMonths: record.termMonths,
    status: record.status,
    requiredApprovals: record.requiredApprovals,
    eligibleVoterCount: record.eligibleVoterCount,
    decisionReason: record.decisionReason,
    reviewedBy: record.reviewedByUserId,
    reviewedAt: record.reviewedAt,
    transactionId: record.resultingTransactionId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });

  private toCommentView = (record: LoanApplicationCommentRecord) => ({
    id: record.id,
    authorUserId: record.authorUserId,
    body: record.body,
    createdAt: record.createdAt,
  });
}
