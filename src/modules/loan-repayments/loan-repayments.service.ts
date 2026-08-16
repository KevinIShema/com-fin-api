import { Injectable } from '@nestjs/common';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { LoanApplicationRepository } from '../loan-applications/repositories/loan-application.repository';
import { ObligationsService } from '../obligations/obligations.service';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { LoanRepaymentRepository, type ListLoanRepaymentsFilter } from './repositories/loan-repayment.repository';
import {
  LoanApplicationNotRepayableError,
  LoanRepaymentNotFoundError,
  LoanRepaymentNotPendingError,
  RepaymentMembershipMismatchError,
} from './domain/loan-repayment.errors';
import type { LoanRepaymentRecord } from './domain/loan-repayment.types';

export interface CallerContext {
  userId: string;
  membershipId: string;
  roleKey: string;
}

export interface RecordRepaymentInput {
  membershipId: string;
  loanApplicationId: string;
  amount: number;
  method: string;
  reference?: string;
  notes?: string;
}

export type ClaimRepaymentInput = Omit<RecordRepaymentInput, 'membershipId'>;

export interface LoanRepaymentView {
  id: string;
  orgId: string;
  loanApplicationId: string;
  membershipId: string;
  amount: number;
  method: string;
  reference: string | null;
  notes: string | null;
  status: string;
  recordedBy: string;
  recordedAt: Date;
  verifiedBy: string | null;
  verifiedAt: Date | null;
  rejectionReason: string | null;
  transactionId: string | null;
}

@Injectable()
export class LoanRepaymentsService {
  constructor(
    private readonly repository: LoanRepaymentRepository,
    private readonly loanApplicationRepository: LoanApplicationRepository,
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
    private readonly obligationsService: ObligationsService,
  ) {}

  async list(
    orgId: string,
    caller: CallerContext,
    filter: Omit<ListLoanRepaymentsFilter, 'membershipId'>,
  ): Promise<{ items: LoanRepaymentView[]; total: number }> {
    const { items, total } = await this.repository.list(orgId, {
      ...filter,
      membershipId: caller.roleKey === 'member' ? caller.membershipId : undefined,
    });
    return { items: items.map(this.toView), total };
  }

  async get(orgId: string, caller: CallerContext, id: string): Promise<LoanRepaymentView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    return this.toView(record);
  }

  /** Officer path — explicit membershipId, but a member caller may only target their own. */
  async record(orgId: string, caller: CallerContext, input: RecordRepaymentInput, idempotencyKey: string): Promise<LoanRepaymentView> {
    if (caller.roleKey === 'member' && input.membershipId !== caller.membershipId) {
      throw new RepaymentMembershipMismatchError();
    }
    return this.createClaim(orgId, caller, input.membershipId, input, idempotencyKey);
  }

  /** Member path — membershipId is never taken from the request body. */
  async claim(orgId: string, caller: CallerContext, input: ClaimRepaymentInput, idempotencyKey: string): Promise<LoanRepaymentView> {
    return this.createClaim(orgId, caller, caller.membershipId, input, idempotencyKey);
  }

  private async createClaim(
    orgId: string,
    caller: CallerContext,
    membershipId: string,
    input: ClaimRepaymentInput,
    idempotencyKey: string,
  ): Promise<LoanRepaymentView> {
    const existing = await this.repository.findByIdempotencyKey(orgId, idempotencyKey);
    if (existing) {
      return this.toView(existing);
    }
    // Confirms this is a real, approved loan belonging to this membership —
    // a repayment claim against a pending/rejected/nonexistent/other-member's
    // application would otherwise sit forever as an unverifiable pending row.
    const application = await this.loanApplicationRepository.findById(orgId, input.loanApplicationId);
    if (!application || application.membershipId !== membershipId || application.status !== 'approved') {
      throw new LoanApplicationNotRepayableError();
    }
    const record = await this.repository.create({
      orgId,
      loanApplicationId: input.loanApplicationId,
      membershipId,
      amount: BigInt(input.amount),
      method: input.method,
      reference: input.reference,
      notes: input.notes,
      idempotencyKey,
      submittedByUserId: caller.userId,
    });
    return this.toView(record);
  }

  /**
   * Mirrors PendingContributionsService.verify() exactly: debits
   * organisation_cash, credits the same member_loan Account that
   * LoanApplicationsService.approve() debited — the loan's outstanding
   * balance is that account's ledger balance falling back toward zero.
   */
  async verify(orgId: string, caller: CallerContext, id: string, idempotencyKey: string): Promise<LoanRepaymentView> {
    const repayment = await this.findOwnedOrThrow(orgId, caller, id);
    if (repayment.status !== 'pending') {
      const existingTransaction = await this.ledgerService.findByIdempotencyKey(orgId, idempotencyKey);
      if (existingTransaction && existingTransaction.id === repayment.resultingTransactionId) {
        return this.toView(repayment);
      }
      throw new LoanRepaymentNotPendingError(repayment.status);
    }

    const [cashAccount, loanAccount] = await Promise.all([
      this.accountService.ensureOrgLevelAccount(orgId, 'organisation_cash'),
      this.accountService.ensureMemberLoanAccount(orgId, repayment.membershipId),
    ]);

    const posted = await this.ledgerService.postTransaction({
      orgId,
      transactionType: 'loan_repayment',
      description: `Loan repayment verified for application ${repayment.loanApplicationId}`,
      idempotencyKey,
      initiatedBy: caller.userId,
      legs: [
        { accountId: cashAccount.id, direction: 'debit', amount: repayment.amount },
        { accountId: loanAccount.id, direction: 'credit', amount: repayment.amount },
      ],
    });

    const updated = await this.repository.markVerified(id, caller.userId, posted.id);

    // Applies this payment against the schedule (oldest installment first) so
    // it shows up as real progress rather than the schedule staying frozen —
    // see ObligationsService.applyLoanRepayment's doc comment for why.
    await this.obligationsService.applyLoanRepayment(
      orgId,
      repayment.membershipId,
      repayment.loanApplicationId,
      bigintToSafeNumber(repayment.amount),
    );

    return this.toView(updated);
  }

  async reject(orgId: string, caller: CallerContext, id: string, rejectionReason: string): Promise<LoanRepaymentView> {
    const repayment = await this.findOwnedOrThrow(orgId, caller, id);
    if (repayment.status !== 'pending') {
      throw new LoanRepaymentNotPendingError(repayment.status);
    }
    const updated = await this.repository.markRejected(id, caller.userId, rejectionReason);
    return this.toView(updated);
  }

  /** A member can never see/act on another membership's repayment — 404s rather than 403s to avoid confirming existence. */
  private async findOwnedOrThrow(orgId: string, caller: CallerContext, id: string): Promise<LoanRepaymentRecord> {
    const record = await this.repository.findById(orgId, id);
    if (!record || (caller.roleKey === 'member' && record.membershipId !== caller.membershipId)) {
      throw new LoanRepaymentNotFoundError();
    }
    return record;
  }

  private toView = (record: LoanRepaymentRecord): LoanRepaymentView => ({
    id: record.id,
    orgId: record.orgId,
    loanApplicationId: record.loanApplicationId,
    membershipId: record.membershipId,
    amount: bigintToSafeNumber(record.amount),
    method: record.method,
    reference: record.reference,
    notes: record.notes,
    status: record.status,
    recordedBy: record.submittedByUserId,
    recordedAt: record.createdAt,
    verifiedBy: record.reviewedByUserId,
    verifiedAt: record.reviewedAt,
    rejectionReason: record.rejectionReason,
    transactionId: record.resultingTransactionId,
  });
}
