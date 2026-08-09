import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { ReceiptService } from '../ledger/payments.service';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { PaymentClaimRepository, type ListPaymentClaimsFilter } from './repositories/payment-claim.repository';
import { ClaimMembershipMismatchError, PaymentClaimNotFoundError, PaymentClaimNotPendingError } from './domain/pending-contribution.errors';
import type { PaymentClaimRecord } from './domain/pending-contribution.types';

export interface CallerContext {
  userId: string;
  membershipId: string;
  roleKey: string;
}

export interface RecordContributionInput {
  membershipId: string;
  contributionScheduleId?: string;
  amount: number;
  method: string;
  reference?: string;
  notes?: string;
}

export type ClaimContributionInput = Omit<RecordContributionInput, 'membershipId'>;

export interface PendingContributionView {
  id: string;
  orgId: string;
  membershipId: string;
  contributionScheduleId: string | null;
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
export class PendingContributionsService {
  constructor(
    private readonly repository: PaymentClaimRepository,
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
    private readonly receiptService: ReceiptService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async list(
    orgId: string,
    caller: CallerContext,
    filter: Omit<ListPaymentClaimsFilter, 'membershipId'>,
  ): Promise<{ items: PendingContributionView[]; total: number }> {
    const { items, total } = await this.repository.list(orgId, {
      ...filter,
      membershipId: caller.roleKey === 'member' ? caller.membershipId : undefined,
    });
    return { items: items.map(this.toView), total };
  }

  async get(orgId: string, caller: CallerContext, id: string): Promise<PendingContributionView> {
    const record = await this.findOwnedOrThrow(orgId, caller, id);
    return this.toView(record);
  }

  /** Officer path — explicit membershipId, but a member caller may only target their own. */
  async record(orgId: string, caller: CallerContext, input: RecordContributionInput, idempotencyKey: string): Promise<PendingContributionView> {
    if (caller.roleKey === 'member' && input.membershipId !== caller.membershipId) {
      throw new ClaimMembershipMismatchError();
    }
    return this.createClaim(orgId, caller, input.membershipId, input, idempotencyKey);
  }

  /** Member path — membershipId is never taken from the request body. */
  async claim(orgId: string, caller: CallerContext, input: ClaimContributionInput, idempotencyKey: string): Promise<PendingContributionView> {
    return this.createClaim(orgId, caller, caller.membershipId, input, idempotencyKey);
  }

  private async createClaim(
    orgId: string,
    caller: CallerContext,
    membershipId: string,
    input: ClaimContributionInput,
    idempotencyKey: string,
  ): Promise<PendingContributionView> {
    const existing = await this.repository.findByIdempotencyKey(orgId, idempotencyKey);
    if (existing) {
      return this.toView(existing);
    }
    const record = await this.repository.create({
      orgId,
      membershipId,
      contributionScheduleId: input.contributionScheduleId,
      claimedAmount: BigInt(input.amount),
      method: input.method,
      reference: input.reference,
      notes: input.notes,
      idempotencyKey,
      submittedByUserId: caller.userId,
    });
    return this.toView(record);
  }

  /**
   * The only path that turns a claim into a real ledger movement — debits the
   * org's cash, credits the member's savings, matching ledger.service.spec.ts's
   * own contribution fixture. Never called from record()/claim() (see plan
   * decision #2: a claim is inert until an officer confirms it).
   */
  async verify(orgId: string, caller: CallerContext, id: string, idempotencyKey: string): Promise<PendingContributionView> {
    const claim = await this.findOwnedOrThrow(orgId, caller, id);
    if (claim.status !== 'pending') {
      // Distinguish a genuine retry of THIS verify call (same idempotency key,
      // already posted) from a real conflict (claim already decided under a
      // different request) — otherwise a network retry after a slow-but-
      // successful first response would incorrectly 409 instead of replaying.
      const existingTransaction = await this.ledgerService.findByIdempotencyKey(orgId, idempotencyKey);
      if (existingTransaction && existingTransaction.id === claim.resultingTransactionId) {
        await this.receiptService.issueForTransaction(orgId, existingTransaction.id, claim.membershipId);
        return this.toView(claim);
      }
      throw new PaymentClaimNotPendingError(claim.status);
    }

    const [cashAccount, savingsAccount] = await Promise.all([
      this.accountService.ensureOrgLevelAccount(orgId, 'organisation_cash'),
      this.accountService.ensureMemberSavingsAccount(orgId, claim.membershipId),
    ]);

    const posted = await this.ledgerService.postTransaction({
      orgId,
      transactionType: 'contribution',
      description: `Contribution verified from claim ${claim.id}`,
      idempotencyKey,
      initiatedBy: caller.userId,
      legs: [
        { accountId: cashAccount.id, direction: 'debit', amount: claim.claimedAmount },
        { accountId: savingsAccount.id, direction: 'credit', amount: claim.claimedAmount },
      ],
    });

    const updated = await this.repository.markVerified(id, caller.userId, posted.id);
    await this.receiptService.issueForTransaction(orgId, posted.id, claim.membershipId);
    if (!posted.replayed) {
      this.eventEmitter.emit(EVENT_NAMES.PAYMENT_CLAIM_CONFIRMED, {
        orgId,
        membershipId: claim.membershipId,
        amount: claim.claimedAmount,
      });
    }
    return this.toView(updated);
  }

  async reject(orgId: string, caller: CallerContext, id: string, rejectionReason: string): Promise<PendingContributionView> {
    const claim = await this.findOwnedOrThrow(orgId, caller, id);
    if (claim.status !== 'pending') {
      throw new PaymentClaimNotPendingError(claim.status);
    }
    const updated = await this.repository.markRejected(id, caller.userId, rejectionReason);
    return this.toView(updated);
  }

  /** A member can never see/act on another membership's claim — 404s rather than 403s to avoid confirming existence. */
  private async findOwnedOrThrow(orgId: string, caller: CallerContext, id: string): Promise<PaymentClaimRecord> {
    const record = await this.repository.findById(orgId, id);
    if (!record || (caller.roleKey === 'member' && record.membershipId !== caller.membershipId)) {
      throw new PaymentClaimNotFoundError();
    }
    return record;
  }

  private toView = (record: PaymentClaimRecord): PendingContributionView => ({
    id: record.id,
    orgId: record.orgId,
    membershipId: record.membershipId,
    contributionScheduleId: record.contributionScheduleId,
    amount: bigintToSafeNumber(record.claimedAmount),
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
