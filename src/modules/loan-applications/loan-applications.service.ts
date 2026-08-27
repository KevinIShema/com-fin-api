import { Injectable } from '@nestjs/common';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { ObligationsService } from '../obligations/obligations.service';
import { PolicyService } from '../policy/policy.service';
import { LoanApplicationRepository, type ListLoanApplicationsFilter } from './repositories/loan-application.repository';
import { LoanApplicationCommentRepository } from './repositories/loan-application-comment.repository';
import {
  InsufficientOrgFundsError,
  LoanApplicationNotFoundError,
  LoanApplicationNotPendingError,
  MemberAlreadyHasOutstandingLoanError,
  MemberBlockedFromNewLoansError,
  StaffCannotSubmitLoanApplicationError,
} from './domain/loan-application.errors';
import type { LoanApplicationCommentRecord, LoanApplicationRecord } from './domain/loan-application.types';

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
  decisionReason: string | null;
  reviewedBy: string | null;
  reviewedAt: Date | null;
  transactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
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
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
    private readonly obligationsService: ObligationsService,
    private readonly policyService: PolicyService,
  ) {}

  async list(
    orgId: string,
    caller: CallerContext,
    filter: Omit<ListLoanApplicationsFilter, 'membershipId'>,
  ): Promise<{ items: LoanApplicationView[]; total: number }> {
    const { items, total } = await this.repository.list(orgId, {
      ...filter,
      membershipId: caller.roleKey === 'member' ? caller.membershipId : undefined,
    });
    return { items: items.map(this.toView), total };
  }

  async get(orgId: string, caller: CallerContext, id: string): Promise<LoanApplicationDetailView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    const [comments, creditSummary, eligibility] = await Promise.all([
      this.commentRepository.listForApplication(orgId, id),
      this.buildCreditSummary(orgId, record.membershipId),
      this.getEligibility(orgId, record.membershipId),
    ]);
    return { ...this.toView(record), comments: comments.map(this.toCommentView), creditSummary, eligibility };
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
  async approve(orgId: string, caller: CallerContext, id: string, idempotencyKey: string, decisionReason?: string): Promise<LoanApplicationView> {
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

    const [loansPolicy, loanAccount, cashAccount] = await Promise.all([
      this.policyService.getLoansPolicy(orgId),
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
      initiatedBy: caller.userId,
      legs: [
        { accountId: loanAccount.id, direction: 'debit', amount: application.requestedAmount },
        { accountId: cashAccount.id, direction: 'credit', amount: application.requestedAmount },
      ],
    });

    const updated = await this.repository.markApproved(id, caller.userId, posted.id, decisionReason);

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

    return this.toView(updated);
  }

  async reject(orgId: string, caller: CallerContext, id: string, decisionReason: string): Promise<LoanApplicationView> {
    const application = await this.findOwnedOrThrow(orgId, caller, id);
    if (application.status !== 'pending') {
      throw new LoanApplicationNotPendingError(application.status);
    }
    const updated = await this.repository.markRejected(id, caller.userId, decisionReason);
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
