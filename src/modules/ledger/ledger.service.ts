import { Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LedgerRepository } from './repositories/ledger.repository';
import { AccountRepository } from './repositories/account.repository';
import type { PostedTransaction, PostTransactionCommand } from './domain/ledger.types';
import { InvalidPostingLegError, LedgerImbalanceError, CrossOrganisationAccountError } from './domain/ledger.errors';
import { EVENT_NAMES } from '../../common/events/event-names.constants';

export interface LedgerTransactionPostedEvent {
  transaction: PostedTransaction;
}

/**
 * The sole entry point for writing to the ledger. `postTransaction()` validates
 * the zero-sum invariant at the service layer (first line of defense) before
 * delegating to LedgerRepository; the DB's deferred constraint trigger is the
 * second line of defense, enforced at commit of the request's transaction.
 */
@Injectable()
export class LedgerService {
  private readonly logger = new Logger(LedgerService.name);

  constructor(
    private readonly ledgerRepository: LedgerRepository,
    private readonly accountRepository: AccountRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async postTransaction(cmd: PostTransactionCommand): Promise<PostedTransaction> {
    const existing = await this.ledgerRepository.findByIdempotencyKey(cmd.orgId, cmd.idempotencyKey);
    if (existing) {
      this.logger.debug(`Idempotent replay for ${cmd.orgId}/${cmd.idempotencyKey}`);
      return existing;
    }

    this.validateLegs(cmd);
    await this.validateAccountsBelongToOrg(cmd);

    const posted = await this.ledgerRepository.createTransactionWithEntries(cmd);

    this.eventEmitter.emit(EVENT_NAMES.LEDGER_TRANSACTION_POSTED, {
      transaction: posted,
    } satisfies LedgerTransactionPostedEvent);

    return posted;
  }

  /**
   * Exposes the same idempotency-key lookup postTransaction() uses internally,
   * for callers that need to distinguish "this exact request already
   * happened" (a legitimate retry) from "this resource has already moved on
   * to a different decision" — see PendingContributionsService.verify() and
   * LoanApplicationsService.approve(), both of which have their own
   * higher-level status guard that would otherwise reject a same-key retry
   * with a 409 instead of replaying it.
   */
  async findByIdempotencyKey(orgId: string, idempotencyKey: string): Promise<PostedTransaction | null> {
    return this.ledgerRepository.findByIdempotencyKey(orgId, idempotencyKey);
  }

  async getAccountBalance(orgId: string, accountId: string): Promise<bigint> {
    const account = await this.accountRepository.findById(orgId, accountId);
    if (!account) {
      throw new CrossOrganisationAccountError(accountId);
    }
    const { debit, credit } = await this.ledgerRepository.sumEntriesByDirection(accountId);
    return account.normalBalanceSide === 'credit' ? credit - debit : debit - credit;
  }

  private validateLegs(cmd: PostTransactionCommand): void {
    if (cmd.legs.length < 2) {
      throw new InvalidPostingLegError('A transaction needs at least two legs (one debit, one credit).');
    }
    let debitTotal = 0n;
    let creditTotal = 0n;
    for (const leg of cmd.legs) {
      if (leg.amount <= 0n) {
        throw new InvalidPostingLegError(`Posting leg amount must be > 0, got ${leg.amount} for account ${leg.accountId}.`);
      }
      if (leg.direction === 'debit') debitTotal += leg.amount;
      else creditTotal += leg.amount;
    }
    if (debitTotal !== creditTotal) {
      throw new LedgerImbalanceError(debitTotal, creditTotal);
    }
  }

  private async validateAccountsBelongToOrg(cmd: PostTransactionCommand): Promise<void> {
    const uniqueAccountIds = [...new Set(cmd.legs.map((leg) => leg.accountId))];
    for (const accountId of uniqueAccountIds) {
      const account = await this.accountRepository.findById(cmd.orgId, accountId);
      if (!account) {
        throw new CrossOrganisationAccountError(accountId);
      }
    }
  }
}
