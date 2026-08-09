import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { ReceiptService } from '../ledger/payments.service';
import { ContributionSchedulesService } from '../contribution-schedules/contribution-schedules.service';
import { ContributionScheduleNotFoundError } from '../contribution-schedules/domain/contribution-schedule.errors';
import {
  EmptyRotationQueueError,
  InsufficientRotationPoolError,
  RotationEntryNotFoundError,
  RotationEntryNotPendingError,
} from './domain/rotation.errors';
import type { RotationQueueRecord } from './domain/rotation.types';
import { RotationQueueRepository } from './repositories/rotation-queue.repository';

export interface RotationQueueEntryView {
  id: string;
  orgId: string;
  contributionScheduleId: string | null;
  membershipId: string;
  memberFullName: string;
  position: number;
  scheduledPeriod: Date;
  status: string;
  paidOutTransactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class RotationService {
  constructor(
    private readonly repository: RotationQueueRepository,
    private readonly ledgerService: LedgerService,
    private readonly accountService: AccountService,
    private readonly contributionSchedulesService: ContributionSchedulesService,
    private readonly eventEmitter: EventEmitter2,
    private readonly receiptService: ReceiptService,
  ) {}

  async list(orgId: string, filter: { page: number; pageSize: number }) {
    const { items, total } = await this.repository.list(orgId, filter);
    return { items: items.map(this.toView), total };
  }

  async advance(orgId: string, userId: string, idempotencyKey: string): Promise<RotationQueueEntryView> {
    const replayed = await this.ledgerService.findByIdempotencyKey(orgId, idempotencyKey);
    if (replayed) {
      const entry = await this.repository.findByPaidOutTransactionId(orgId, replayed.id);
      if (entry) {
        await this.receiptService.issueForTransaction(orgId, replayed.id, entry.membershipId);
        return this.toView(entry);
      }
    }

    const next = await this.repository.findNextPending(orgId);
    if (!next) {
      throw new EmptyRotationQueueError();
    }

    const payoutAmount = await this.resolvePayoutAmount(orgId, next);
    const [poolAccount, cashAccount] = await Promise.all([
      this.accountService.ensureOrgLevelAccount(orgId, 'rotation_pool'),
      this.accountService.ensureOrgLevelAccount(orgId, 'organisation_cash'),
    ]);

    const poolBalance = await this.accountService.getBalance(orgId, poolAccount.id);
    if (poolBalance < payoutAmount) {
      throw new InsufficientRotationPoolError();
    }

    const posted = await this.ledgerService.postTransaction({
      orgId,
      transactionType: 'rotation_payout',
      description: `Rotation payout to ${next.memberFullName} (position ${next.position})`,
      idempotencyKey,
      initiatedBy: userId,
      legs: [
        { accountId: poolAccount.id, direction: 'debit', amount: payoutAmount },
        { accountId: cashAccount.id, direction: 'credit', amount: payoutAmount },
      ],
    });

    const updated = await this.repository.markPaidOut(orgId, next.id, posted.id, userId);
    await this.receiptService.issueForTransaction(orgId, posted.id, updated.membershipId);
    this.eventEmitter.emit(EVENT_NAMES.ROTATION_QUEUE_ADVANCED, { orgId, entryId: updated.id, transactionId: posted.id });
    return this.toView(updated);
  }

  async skip(orgId: string, userId: string, entryId: string, reason?: string): Promise<RotationQueueEntryView> {
    const entry = await this.requirePending(orgId, entryId);
    const updated = await this.repository.markSkipped(orgId, entry.id, userId, reason);
    this.eventEmitter.emit(EVENT_NAMES.ROTATION_QUEUE_SKIPPED, { orgId, entryId: updated.id });
    return this.toView(updated);
  }

  async replace(
    orgId: string,
    userId: string,
    entryId: string,
    replacementMembershipId: string,
  ): Promise<RotationQueueEntryView> {
    await this.requirePending(orgId, entryId);
    const updated = await this.repository.markReplaced(orgId, entryId, userId, replacementMembershipId);
    this.eventEmitter.emit(EVENT_NAMES.ROTATION_QUEUE_REPLACED, { orgId, entryId, replacementEntryId: updated.id });
    return this.toView(updated);
  }

  async pauseSchedule(orgId: string, userId: string, contributionScheduleId: string, reason?: string) {
    await this.contributionSchedulesService.get(orgId, contributionScheduleId).catch(() => {
      throw new ContributionScheduleNotFoundError();
    });
    const pausedCount = await this.repository.pauseScheduleEntries(orgId, contributionScheduleId, userId, reason);
    this.eventEmitter.emit(EVENT_NAMES.ROTATION_QUEUE_PAUSED, { orgId, contributionScheduleId, pausedCount });
    return this.contributionSchedulesService.get(orgId, contributionScheduleId);
  }

  private async resolvePayoutAmount(orgId: string, entry: RotationQueueRecord): Promise<bigint> {
    const scheduleAmount = await this.repository.getScheduleAmountExpected(orgId, entry.contributionScheduleId);
    if (scheduleAmount && scheduleAmount > 0n) {
      return scheduleAmount;
    }
    const poolAccount = await this.accountService.ensureOrgLevelAccount(orgId, 'rotation_pool');
    const poolBalance = await this.accountService.getBalance(orgId, poolAccount.id);
    if (poolBalance <= 0n) {
      throw new InsufficientRotationPoolError();
    }
    return poolBalance;
  }

  private async requirePending(orgId: string, entryId: string): Promise<RotationQueueRecord> {
    const entry = await this.repository.findById(orgId, entryId);
    if (!entry) {
      throw new RotationEntryNotFoundError();
    }
    if (entry.status !== 'pending') {
      throw new RotationEntryNotPendingError(entry.status);
    }
    return entry;
  }

  private toView = (record: RotationQueueRecord): RotationQueueEntryView => ({
    id: record.id,
    orgId: record.orgId,
    contributionScheduleId: record.contributionScheduleId,
    membershipId: record.membershipId,
    memberFullName: record.memberFullName,
    position: record.position,
    scheduledPeriod: record.scheduledPeriod,
    status: record.status,
    paidOutTransactionId: record.paidOutTransactionId,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}
