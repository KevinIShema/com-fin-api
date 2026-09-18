import { EventEmitter2 } from '@nestjs/event-emitter';
import { mock, MockProxy } from 'jest-mock-extended';
import { LedgerService } from './ledger.service';
import { LedgerRepository } from './repositories/ledger.repository';
import { AccountRepository } from './repositories/account.repository';
import {
  CrossOrganisationAccountError,
  InvalidPostingLegError,
  LedgerImbalanceError,
  TransactionAlreadyReversedError,
  TransactionNotFoundError,
} from './domain/ledger.errors';
import type { AccountRecord, PostedTransaction, PostTransactionCommand } from './domain/ledger.types';
import { EVENT_NAMES } from '../../common/events/event-names.constants';

describe('LedgerService', () => {
  let ledgerRepository: MockProxy<LedgerRepository>;
  let accountRepository: MockProxy<AccountRepository>;
  let eventEmitter: MockProxy<EventEmitter2>;
  let service: LedgerService;

  const orgId = 'org-1';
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

  const baseCommand: PostTransactionCommand = {
    orgId,
    transactionType: 'contribution',
    idempotencyKey: 'idem-1',
    initiatedBy: 'user-1',
    legs: [
      { accountId: cashAccount.id, direction: 'debit', amount: 5000n },
      { accountId: savingsAccount.id, direction: 'credit', amount: 5000n },
    ],
  };

  beforeEach(() => {
    ledgerRepository = mock<LedgerRepository>();
    accountRepository = mock<AccountRepository>();
    eventEmitter = mock<EventEmitter2>();
    service = new LedgerService(ledgerRepository, accountRepository, eventEmitter);

    ledgerRepository.findByIdempotencyKey.mockResolvedValue(null);
    accountRepository.findById.mockImplementation(async (_org, accountId) =>
      accountId === cashAccount.id ? cashAccount : accountId === savingsAccount.id ? savingsAccount : null,
    );
  });

  it('posts a balanced transaction and emits ledger.transaction.posted', async () => {
    const posted: PostedTransaction = {
      id: 'txn-1',
      orgId,
      transactionType: 'contribution',
      description: null,
      idempotencyKey: 'idem-1',
      initiatedBy: 'user-1',
      occurredAt: new Date(),
      legs: baseCommand.legs,
      replayed: false,
    };
    ledgerRepository.createTransactionWithEntries.mockResolvedValue(posted);

    const result = await service.postTransaction(baseCommand);

    expect(result).toBe(posted);
    expect(ledgerRepository.createTransactionWithEntries).toHaveBeenCalledWith(baseCommand);
    expect(eventEmitter.emit).toHaveBeenCalledWith(EVENT_NAMES.LEDGER_TRANSACTION_POSTED, { transaction: posted });
  });

  it('replays an existing transaction for a repeated idempotency key without writing again', async () => {
    const existing: PostedTransaction = {
      id: 'txn-1',
      orgId,
      transactionType: 'contribution',
      description: null,
      idempotencyKey: 'idem-1',
      initiatedBy: 'user-1',
      occurredAt: new Date(),
      legs: baseCommand.legs,
      replayed: true,
    };
    ledgerRepository.findByIdempotencyKey.mockResolvedValue(existing);

    const result = await service.postTransaction(baseCommand);

    expect(result).toBe(existing);
    expect(ledgerRepository.createTransactionWithEntries).not.toHaveBeenCalled();
    expect(eventEmitter.emit).not.toHaveBeenCalled();
  });

  it('rejects a transaction whose legs do not sum to zero', async () => {
    const unbalanced: PostTransactionCommand = {
      ...baseCommand,
      legs: [
        { accountId: cashAccount.id, direction: 'debit', amount: 5000n },
        { accountId: savingsAccount.id, direction: 'credit', amount: 4000n },
      ],
    };

    await expect(service.postTransaction(unbalanced)).rejects.toThrow(LedgerImbalanceError);
    expect(ledgerRepository.createTransactionWithEntries).not.toHaveBeenCalled();
  });

  it('rejects a transaction with a non-positive leg amount', async () => {
    const invalid: PostTransactionCommand = {
      ...baseCommand,
      legs: [
        { accountId: cashAccount.id, direction: 'debit', amount: 0n },
        { accountId: savingsAccount.id, direction: 'credit', amount: 0n },
      ],
    };

    await expect(service.postTransaction(invalid)).rejects.toThrow(InvalidPostingLegError);
  });

  it('rejects a transaction with fewer than two legs', async () => {
    const invalid: PostTransactionCommand = {
      ...baseCommand,
      legs: [{ accountId: cashAccount.id, direction: 'debit', amount: 5000n }],
    };

    await expect(service.postTransaction(invalid)).rejects.toThrow(InvalidPostingLegError);
  });

  it('rejects a leg referencing an account outside the transaction org', async () => {
    accountRepository.findById.mockResolvedValue(null);

    await expect(service.postTransaction(baseCommand)).rejects.toThrow(CrossOrganisationAccountError);
    expect(ledgerRepository.createTransactionWithEntries).not.toHaveBeenCalled();
  });

  it('derives balance using the account normal balance side', async () => {
    accountRepository.findById.mockResolvedValueOnce(savingsAccount); // credit-normal
    ledgerRepository.sumEntriesByDirection.mockResolvedValueOnce({ debit: 1000n, credit: 6000n });

    const balance = await service.getAccountBalance(orgId, savingsAccount.id);

    expect(balance).toBe(5000n);
  });

  it('derives balance for a debit-normal account with the opposite sign convention', async () => {
    accountRepository.findById.mockResolvedValueOnce(cashAccount); // debit-normal
    ledgerRepository.sumEntriesByDirection.mockResolvedValueOnce({ debit: 9000n, credit: 4000n });

    const balance = await service.getAccountBalance(orgId, cashAccount.id);

    expect(balance).toBe(5000n);
  });

  describe('reverseTransaction', () => {
    const original: PostedTransaction = {
      id: 'txn-original',
      orgId,
      transactionType: 'contribution',
      description: null,
      idempotencyKey: 'idem-original',
      initiatedBy: 'user-1',
      occurredAt: new Date(),
      legs: [
        { accountId: cashAccount.id, direction: 'debit', amount: 5000n },
        { accountId: savingsAccount.id, direction: 'credit', amount: 5000n },
      ],
      replayed: false,
    };

    it('posts a mirrored compensating transaction and records the reversal link', async () => {
      ledgerRepository.findById.mockResolvedValue(original);
      ledgerRepository.findReversalForOriginal.mockResolvedValue(null);
      const reversal: PostedTransaction = {
        ...original,
        id: 'txn-reversal',
        transactionType: 'correction',
        idempotencyKey: 'idem-reverse',
        legs: [
          { accountId: cashAccount.id, direction: 'credit', amount: 5000n },
          { accountId: savingsAccount.id, direction: 'debit', amount: 5000n },
        ],
      };
      ledgerRepository.createTransactionWithEntries.mockResolvedValue(reversal);

      const result = await service.reverseTransaction(orgId, 'txn-original', 'Wrong member', 'user-2', 'idem-reverse');

      expect(result).toBe(reversal);
      expect(ledgerRepository.createTransactionWithEntries).toHaveBeenCalledWith(
        expect.objectContaining({
          transactionType: 'correction',
          legs: [
            { accountId: cashAccount.id, direction: 'credit', amount: 5000n },
            { accountId: savingsAccount.id, direction: 'debit', amount: 5000n },
          ],
        }),
      );
      expect(ledgerRepository.recordReversal).toHaveBeenCalledWith(orgId, 'txn-original', 'txn-reversal', 'Wrong member', 'user-2');
    });

    it('refuses to reverse an already-reversed transaction', async () => {
      ledgerRepository.findById.mockImplementation(async (_org, id) => (id === 'txn-original' ? original : null));
      ledgerRepository.findReversalForOriginal.mockResolvedValue({
        id: 'reversal-row',
        orgId,
        originalTransactionId: 'txn-original',
        reversalTransactionId: 'txn-already-reversed',
        reason: 'first reversal',
        initiatedByUserId: 'user-1',
        createdAt: new Date(),
      });

      await expect(service.reverseTransaction(orgId, 'txn-original', 'Try again', 'user-2', 'idem-reverse-2')).rejects.toThrow(
        TransactionAlreadyReversedError,
      );
      expect(ledgerRepository.createTransactionWithEntries).not.toHaveBeenCalled();
    });

    it('404s reversing a transaction that does not exist in this org', async () => {
      ledgerRepository.findById.mockResolvedValue(null);

      await expect(service.reverseTransaction(orgId, 'txn-missing', 'reason', 'user-2', 'idem-x')).rejects.toThrow(TransactionNotFoundError);
    });
  });
});
