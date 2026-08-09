import { mock, MockProxy } from 'jest-mock-extended';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { ReceiptService } from '../ledger/payments.service';
import { ContributionSchedulesService } from '../contribution-schedules/contribution-schedules.service';
import { EmptyRotationQueueError, InsufficientRotationPoolError } from './domain/rotation.errors';
import type { RotationQueueRecord } from './domain/rotation.types';
import { RotationService } from './rotation.service';
import { RotationQueueRepository } from './repositories/rotation-queue.repository';

describe('RotationService', () => {
  let repository: MockProxy<RotationQueueRepository>;
  let ledgerService: MockProxy<LedgerService>;
  let accountService: MockProxy<AccountService>;
  let schedulesService: MockProxy<ContributionSchedulesService>;
  let receiptService: MockProxy<ReceiptService>;
  let service: RotationService;

  const orgId = 'org-1';
  const userId = 'user-1';
  const entry: RotationQueueRecord = {
    id: 'entry-1',
    orgId,
    contributionScheduleId: 'schedule-1',
    membershipId: 'member-1',
    memberFullName: 'Alice Member',
    position: 1,
    scheduledPeriod: new Date('2026-08-01'),
    status: 'pending',
    paidOutTransactionId: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    repository = mock<RotationQueueRepository>();
    ledgerService = mock<LedgerService>();
    accountService = mock<AccountService>();
    schedulesService = mock<ContributionSchedulesService>();
    receiptService = mock<ReceiptService>();
    service = new RotationService(repository, ledgerService, accountService, schedulesService, mock<EventEmitter2>(), receiptService);
  });

  it('throws when the queue has no pending entries', async () => {
    repository.findNextPending.mockResolvedValue(null);

    await expect(service.advance(orgId, userId, 'idem-1')).rejects.toThrow(EmptyRotationQueueError);
  });

  it('posts a rotation payout and marks the entry paid_out', async () => {
    repository.findNextPending.mockResolvedValue(entry);
    repository.getScheduleAmountExpected.mockResolvedValue(50_000n);
    accountService.ensureOrgLevelAccount.mockImplementation(async (_org, type) => ({
      id: `${type}-account`,
      orgId,
      ownerMembershipId: null,
      accountType: type,
      normalBalanceSide: type === 'rotation_pool' ? 'credit' : 'debit',
      currency: 'RWF',
      status: 'active',
    }));
    accountService.getBalance.mockResolvedValue(100_000n);
    ledgerService.postTransaction.mockResolvedValue({
      id: 'txn-1',
      orgId,
      transactionType: 'rotation_payout',
      description: 'payout',
      idempotencyKey: 'idem-1',
      initiatedBy: userId,
      occurredAt: new Date(),
      legs: [],
      replayed: false,
    });
    repository.markPaidOut.mockResolvedValue({ ...entry, status: 'paid_out', paidOutTransactionId: 'txn-1' });

    const result = await service.advance(orgId, userId, 'idem-1');

    expect(ledgerService.postTransaction).toHaveBeenCalledWith(
      expect.objectContaining({
        transactionType: 'rotation_payout',
        legs: [
          { accountId: 'rotation_pool-account', direction: 'debit', amount: 50_000n },
          { accountId: 'organisation_cash-account', direction: 'credit', amount: 50_000n },
        ],
      }),
    );
    expect(result.status).toBe('paid_out');
  });

  it('throws when the rotation pool cannot cover the payout', async () => {
    repository.findNextPending.mockResolvedValue(entry);
    repository.getScheduleAmountExpected.mockResolvedValue(50_000n);
    accountService.ensureOrgLevelAccount.mockResolvedValue({
      id: 'pool',
      orgId,
      ownerMembershipId: null,
      accountType: 'rotation_pool',
      normalBalanceSide: 'credit',
      currency: 'RWF',
      status: 'active',
    });
    accountService.getBalance.mockResolvedValue(10_000n);

    await expect(service.advance(orgId, userId, 'idem-1')).rejects.toThrow(InsufficientRotationPoolError);
  });
});
