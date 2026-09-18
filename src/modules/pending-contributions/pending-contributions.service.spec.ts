import { mock, MockProxy } from 'jest-mock-extended';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PendingContributionsService } from './pending-contributions.service';
import { PaymentClaimRepository } from './repositories/payment-claim.repository';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { ReceiptService } from '../ledger/payments.service';
import { ClaimMembershipMismatchError, PaymentClaimNotFoundError, PaymentClaimNotPendingError } from './domain/pending-contribution.errors';
import type { PaymentClaimRecord } from './domain/pending-contribution.types';
import type { AccountRecord, PostedTransaction } from '../ledger/domain/ledger.types';

describe('PendingContributionsService', () => {
  let repository: MockProxy<PaymentClaimRepository>;
  let accountService: MockProxy<AccountService>;
  let ledgerService: MockProxy<LedgerService>;
  let receiptService: MockProxy<ReceiptService>;
  let eventEmitter: MockProxy<EventEmitter2>;
  let service: PendingContributionsService;

  const orgId = 'org-1';
  const officer = { userId: 'user-treasurer', membershipId: 'staff-1', roleKey: 'treasurer' };
  const member = { userId: 'user-member', membershipId: 'membership-1', roleKey: 'member' };

  const pendingClaim: PaymentClaimRecord = {
    id: 'claim-1',
    orgId,
    membershipId: 'membership-1',
    contributionScheduleId: null,
    claimedAmount: 5000n,
    method: 'cash',
    reference: null,
    notes: 'Paid in person',
    idempotencyKey: 'idem-record-1',
    status: 'pending',
    submittedByUserId: 'user-member',
    reviewedByUserId: null,
    reviewedAt: null,
    rejectionReason: null,
    resultingTransactionId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  const cashAccount: AccountRecord = {
    id: 'acct-cash',
    accountNumber: '4012345674',
    orgId,
    ownerMembershipId: null,
    accountType: 'organisation_cash',
    normalBalanceSide: 'debit',
    currency: 'RWF',
    status: 'active',
  };
  const savingsAccount: AccountRecord = {
    id: 'acct-savings',
    accountNumber: '1012345678',
    orgId,
    ownerMembershipId: 'membership-1',
    accountType: 'member_savings',
    normalBalanceSide: 'credit',
    currency: 'RWF',
    status: 'active',
  };

  beforeEach(() => {
    repository = mock<PaymentClaimRepository>();
    accountService = mock<AccountService>();
    ledgerService = mock<LedgerService>();
    receiptService = mock<ReceiptService>();
    eventEmitter = mock<EventEmitter2>();
    service = new PendingContributionsService(repository, accountService, ledgerService, receiptService, eventEmitter);
  });

  describe('record', () => {
    it('creates a claim for the given membershipId when the caller is an officer', async () => {
      repository.findByIdempotencyKey.mockResolvedValue(null);
      repository.create.mockResolvedValue(pendingClaim);

      const result = await service.record(
        orgId,
        officer,
        { membershipId: 'membership-1', amount: 5000, method: 'cash', notes: 'Paid in person' },
        'idem-record-1',
      );

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ orgId, membershipId: 'membership-1', claimedAmount: 5000n, submittedByUserId: officer.userId }),
      );
      expect(result.amount).toBe(5000);
      expect(result.status).toBe('pending');
    });

    it('rejects a member trying to record a claim for a different membership', async () => {
      await expect(
        service.record(orgId, member, { membershipId: 'someone-elses-membership', amount: 5000, method: 'cash' }, 'idem-x'),
      ).rejects.toThrow(ClaimMembershipMismatchError);
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('replays an existing claim for a repeated idempotency key without creating a duplicate', async () => {
      repository.findByIdempotencyKey.mockResolvedValue(pendingClaim);

      const result = await service.record(orgId, officer, { membershipId: 'membership-1', amount: 5000, method: 'cash' }, 'idem-record-1');

      expect(repository.create).not.toHaveBeenCalled();
      expect(result.id).toBe('claim-1');
    });
  });

  describe('claim', () => {
    it('always uses the caller\'s own membershipId, ignoring anything client-supplied', async () => {
      repository.findByIdempotencyKey.mockResolvedValue(null);
      repository.create.mockResolvedValue(pendingClaim);

      await service.claim(orgId, member, { amount: 5000, method: 'mobile_money' }, 'idem-claim-1');

      expect(repository.create).toHaveBeenCalledWith(expect.objectContaining({ membershipId: member.membershipId }));
    });
  });

  describe('verify', () => {
    it('posts a debit-cash/credit-savings transaction and marks the claim verified', async () => {
      repository.findById.mockResolvedValue(pendingClaim);
      accountService.ensureOrgLevelAccount.mockResolvedValue(cashAccount);
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      const posted: PostedTransaction = {
        id: 'txn-1',
        orgId,
        transactionType: 'contribution',
        description: null,
        idempotencyKey: 'idem-verify-1',
        initiatedBy: officer.userId,
        occurredAt: new Date(),
        legs: [],
        replayed: false,
      };
      ledgerService.postTransaction.mockResolvedValue(posted);
      repository.markVerified.mockResolvedValue({ ...pendingClaim, status: 'verified', resultingTransactionId: 'txn-1', reviewedByUserId: officer.userId });

      const result = await service.verify(orgId, officer, 'claim-1', 'idem-verify-1');

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId,
          transactionType: 'contribution',
          idempotencyKey: 'idem-verify-1',
          legs: [
            { accountId: cashAccount.id, direction: 'debit', amount: 5000n },
            { accountId: savingsAccount.id, direction: 'credit', amount: 5000n },
          ],
        }),
      );
      expect(repository.markVerified).toHaveBeenCalledWith('claim-1', officer.userId, 'txn-1');
      expect(result.status).toBe('verified');
      expect(result.transactionId).toBe('txn-1');
    });

    it('replays a same-key retry of an already-verified claim instead of 409ing', async () => {
      const verified = { ...pendingClaim, status: 'verified' as const, resultingTransactionId: 'txn-1', reviewedByUserId: officer.userId };
      repository.findById.mockResolvedValue(verified);
      ledgerService.findByIdempotencyKey.mockResolvedValue({
        id: 'txn-1',
        orgId,
        transactionType: 'contribution',
        description: null,
        idempotencyKey: 'idem-verify-1',
        initiatedBy: officer.userId,
        occurredAt: new Date(),
        legs: [],
        replayed: true,
      });

      const result = await service.verify(orgId, officer, 'claim-1', 'idem-verify-1');

      expect(result.status).toBe('verified');
      expect(result.transactionId).toBe('txn-1');
      expect(repository.markVerified).not.toHaveBeenCalled();
    });

    it('409s a verify retry that reuses a key from a DIFFERENT (unrelated) transaction', async () => {
      const verified = { ...pendingClaim, status: 'verified' as const, resultingTransactionId: 'txn-1' };
      repository.findById.mockResolvedValue(verified);
      ledgerService.findByIdempotencyKey.mockResolvedValue(null);

      await expect(service.verify(orgId, officer, 'claim-1', 'idem-verify-1')).rejects.toThrow(PaymentClaimNotPendingError);
    });

    it('refuses to verify a claim that has already been decided', async () => {
      repository.findById.mockResolvedValue({ ...pendingClaim, status: 'rejected' });

      await expect(service.verify(orgId, officer, 'claim-1', 'idem-verify-1')).rejects.toThrow(PaymentClaimNotPendingError);
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('404s a member trying to verify a claim (member never has update:PaymentClaim, but defense in depth)', async () => {
      repository.findById.mockResolvedValue({ ...pendingClaim, membershipId: 'someone-elses-membership' });

      await expect(service.verify(orgId, member, 'claim-1', 'idem-verify-1')).rejects.toThrow(PaymentClaimNotFoundError);
    });
  });

  describe('reject', () => {
    it('marks the claim rejected without touching the ledger', async () => {
      repository.findById.mockResolvedValue(pendingClaim);
      repository.markRejected.mockResolvedValue({ ...pendingClaim, status: 'rejected', rejectionReason: 'No matching payment' });

      const result = await service.reject(orgId, officer, 'claim-1', 'No matching payment');

      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
      expect(repository.markRejected).toHaveBeenCalledWith('claim-1', officer.userId, 'No matching payment');
      expect(result.status).toBe('rejected');
    });

    it('refuses to reject an already-verified claim', async () => {
      repository.findById.mockResolvedValue({ ...pendingClaim, status: 'verified' });

      await expect(service.reject(orgId, officer, 'claim-1', 'too late')).rejects.toThrow(PaymentClaimNotPendingError);
    });
  });

  describe('list', () => {
    it('scopes the list to the caller\'s own membershipId when the caller is a member', async () => {
      repository.list.mockResolvedValue({ items: [pendingClaim], total: 1 });

      await service.list(orgId, member, { page: 1, pageSize: 20 });

      expect(repository.list).toHaveBeenCalledWith(orgId, { page: 1, pageSize: 20, membershipId: member.membershipId });
    });

    it('does not scope the list when the caller is staff', async () => {
      repository.list.mockResolvedValue({ items: [], total: 0 });

      await service.list(orgId, officer, { page: 1, pageSize: 20 });

      expect(repository.list).toHaveBeenCalledWith(orgId, { page: 1, pageSize: 20, membershipId: undefined });
    });
  });
});
