import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { RotationQueueRecord, RotationQueueStatus } from '../domain/rotation.types';

export interface ListRotationQueueFilter {
  page: number;
  pageSize: number;
}

@Injectable()
export class RotationQueueRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListRotationQueueFilter): Promise<{ items: RotationQueueRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const [rows, total] = await Promise.all([
      tx.rotationQueue.findMany({
        where: { orgId },
        include: { membership: { include: { user: true } } },
        orderBy: [{ position: 'asc' }, { scheduledPeriod: 'asc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.rotationQueue.count({ where: { orgId } }),
    ]);
    return { items: rows.map((row) => this.toRecord(row)), total };
  }

  async findById(orgId: string, entryId: string): Promise<RotationQueueRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.rotationQueue.findFirst({
      where: { id: entryId, orgId },
      include: { membership: { include: { user: true } } },
    });
    return row ? this.toRecord(row) : null;
  }

  async findNextPending(orgId: string): Promise<RotationQueueRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.rotationQueue.findFirst({
      where: { orgId, status: 'pending' },
      include: { membership: { include: { user: true } } },
      orderBy: [{ position: 'asc' }, { scheduledPeriod: 'asc' }],
    });
    return row ? this.toRecord(row) : null;
  }

  async findByPaidOutTransactionId(orgId: string, transactionId: string): Promise<RotationQueueRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.rotationQueue.findFirst({
      where: { orgId, paidOutTransactionId: transactionId },
      include: { membership: { include: { user: true } } },
    });
    return row ? this.toRecord(row) : null;
  }

  async markPaidOut(
    orgId: string,
    entryId: string,
    transactionId: string,
    actionedByUserId: string,
  ): Promise<RotationQueueRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.rotationQueue.update({
      where: { id: entryId },
      data: {
        status: 'paid_out',
        paidOutTransactionId: transactionId,
        actionedByUserId,
      },
      include: { membership: { include: { user: true } } },
    });
    if (row.orgId !== orgId) throw new Error('Rotation entry org mismatch.');
    return this.toRecord(row);
  }

  async markSkipped(
    orgId: string,
    entryId: string,
    actionedByUserId: string,
    reason?: string,
  ): Promise<RotationQueueRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.rotationQueue.update({
      where: { id: entryId },
      data: {
        status: 'skipped',
        skippedAt: new Date(),
        skipReason: reason ?? null,
        actionedByUserId,
      },
      include: { membership: { include: { user: true } } },
    });
    if (row.orgId !== orgId) throw new Error('Rotation entry org mismatch.');
    return this.toRecord(row);
  }

  async markReplaced(
    orgId: string,
    entryId: string,
    actionedByUserId: string,
    replacementMembershipId: string,
  ): Promise<RotationQueueRecord> {
    const tx = this.tenantContext.getClient();
    const existing = await tx.rotationQueue.findFirst({
      where: { id: entryId, orgId },
      include: { membership: { include: { user: true } } },
    });
    if (!existing) throw new Error('Rotation entry not found.');

    await tx.rotationQueue.update({
      where: { id: entryId },
      data: {
        status: 'replaced',
        replacedAt: new Date(),
        actionedByUserId,
      },
    });

    const replacement = await tx.membership.findFirst({
      where: { id: replacementMembershipId, orgId },
      include: { user: true },
    });
    if (!replacement) throw new Error('Replacement membership not found.');

    const created = await tx.rotationQueue.create({
      data: {
        orgId,
        contributionScheduleId: existing.contributionScheduleId,
        membershipId: replacementMembershipId,
        position: existing.position,
        scheduledPeriod: existing.scheduledPeriod,
        status: 'pending',
        predecessorEntryId: existing.id,
      },
      include: { membership: { include: { user: true } } },
    });
    return this.toRecord(created);
  }

  async pauseScheduleEntries(
    orgId: string,
    contributionScheduleId: string,
    actionedByUserId: string,
    reason?: string,
  ): Promise<number> {
    const tx = this.tenantContext.getClient();
    const result = await tx.rotationQueue.updateMany({
      where: { orgId, contributionScheduleId, status: 'pending' },
      data: {
        status: 'paused',
        pausedAt: new Date(),
        pauseReason: reason ?? null,
        actionedByUserId,
      },
    });
    return result.count;
  }

  async getScheduleAmountExpected(orgId: string, scheduleId: string | null): Promise<bigint | null> {
    if (!scheduleId) return null;
    const tx = this.tenantContext.getClient();
    const schedule = await tx.contributionSchedule.findFirst({ where: { id: scheduleId, orgId } });
    return schedule?.amountExpected ?? null;
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    contributionScheduleId: string | null;
    membershipId: string;
    position: number;
    scheduledPeriod: Date;
    status: string;
    paidOutTransactionId: string | null;
    createdAt: Date;
    updatedAt: Date;
    membership: { user: { fullName: string } };
  }): RotationQueueRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      contributionScheduleId: row.contributionScheduleId,
      membershipId: row.membershipId,
      memberFullName: row.membership.user.fullName,
      position: row.position,
      scheduledPeriod: row.scheduledPeriod,
      status: row.status as RotationQueueStatus,
      paidOutTransactionId: row.paidOutTransactionId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
