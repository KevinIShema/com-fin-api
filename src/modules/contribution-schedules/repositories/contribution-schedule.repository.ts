import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { ContributionScheduleRecord } from '../domain/contribution-schedule.types';

export interface ListContributionSchedulesFilter {
  groupId?: string;
  page: number;
  pageSize: number;
}

export interface CreateContributionScheduleInput {
  groupId?: string;
  name: string;
  frequency: string;
  amountExpected: bigint;
  startDate: Date;
  endDate?: Date;
}

export interface UpdateContributionScheduleInput {
  name?: string;
  frequency?: string;
  amountExpected?: bigint;
  startDate?: Date;
  endDate?: Date | null;
  status?: string;
}

@Injectable()
export class ContributionScheduleRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListContributionSchedulesFilter): Promise<{ items: ContributionScheduleRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = { orgId, ...(filter.groupId ? { groupId: filter.groupId } : {}) };
    const [rows, total] = await Promise.all([
      tx.contributionSchedule.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.contributionSchedule.count({ where }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  /**
   * The schedule(s) applicable to a member: their group's active schedules if
   * they belong to one, otherwise the org-wide (groupId null) active ones.
   * Used by the member dashboard summary to pick a "next contribution" —
   * not a general-purpose listing method, so it skips pagination.
   */
  async listActiveForGroup(orgId: string, groupId: string | null): Promise<ContributionScheduleRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.contributionSchedule.findMany({
      where: { orgId, groupId, status: 'active' },
      orderBy: { startDate: 'asc' },
    });
    return rows.map(this.toRecord);
  }

  async findById(orgId: string, scheduleId: string): Promise<ContributionScheduleRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.contributionSchedule.findFirst({ where: { id: scheduleId, orgId } });
    return row ? this.toRecord(row) : null;
  }

  async create(orgId: string, input: CreateContributionScheduleInput): Promise<ContributionScheduleRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.contributionSchedule.create({
      data: {
        orgId,
        groupId: input.groupId ?? null,
        name: input.name,
        frequency: input.frequency,
        amountExpected: input.amountExpected,
        startDate: input.startDate,
        endDate: input.endDate ?? null,
      },
    });
    return this.toRecord(row);
  }

  async update(
    orgId: string,
    scheduleId: string,
    input: UpdateContributionScheduleInput,
  ): Promise<ContributionScheduleRecord | null> {
    const existing = await this.findById(orgId, scheduleId);
    if (!existing) {
      return null;
    }
    const tx = this.tenantContext.getClient();
    const row = await tx.contributionSchedule.update({
      where: { id: scheduleId },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
        ...(input.amountExpected !== undefined ? { amountExpected: input.amountExpected } : {}),
        ...(input.startDate !== undefined ? { startDate: input.startDate } : {}),
        ...(input.endDate !== undefined ? { endDate: input.endDate } : {}),
        ...(input.status !== undefined ? { status: input.status } : {}),
      },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    groupId: string | null;
    name: string;
    frequency: string;
    amountExpected: bigint;
    startDate: Date;
    endDate: Date | null;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  }): ContributionScheduleRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      groupId: row.groupId,
      name: row.name,
      frequency: row.frequency as ContributionScheduleRecord['frequency'],
      amountExpected: row.amountExpected,
      startDate: row.startDate,
      endDate: row.endDate,
      status: row.status as ContributionScheduleRecord['status'],
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
