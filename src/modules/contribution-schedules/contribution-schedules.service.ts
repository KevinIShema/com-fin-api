import { Injectable } from '@nestjs/common';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { ContributionScheduleRepository, type ListContributionSchedulesFilter, type UpdateContributionScheduleInput } from './repositories/contribution-schedule.repository';
import { ContributionScheduleNotFoundError } from './domain/contribution-schedule.errors';
import type { ContributionScheduleRecord } from './domain/contribution-schedule.types';

export interface CreateContributionScheduleServiceInput {
  groupId?: string;
  name: string;
  frequency: string;
  amountExpected: number;
  startDate: string;
  endDate?: string;
}

export interface UpdateContributionScheduleServiceInput {
  name?: string;
  frequency?: string;
  amountExpected?: number;
  startDate?: string;
  endDate?: string | null;
  status?: string;
}

export interface ContributionScheduleView {
  id: string;
  orgId: string;
  groupId: string | null;
  name: string;
  frequency: string;
  amountExpected: number;
  startDate: Date;
  endDate: Date | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

@Injectable()
export class ContributionSchedulesService {
  constructor(private readonly repository: ContributionScheduleRepository) {}

  async list(orgId: string, filter: ListContributionSchedulesFilter): Promise<{ items: ContributionScheduleView[]; total: number }> {
    const { items, total } = await this.repository.list(orgId, filter);
    return { items: items.map(this.toView), total };
  }

  async get(orgId: string, scheduleId: string): Promise<ContributionScheduleView> {
    const record = await this.repository.findById(orgId, scheduleId);
    if (!record) {
      throw new ContributionScheduleNotFoundError();
    }
    return this.toView(record);
  }

  async create(orgId: string, input: CreateContributionScheduleServiceInput): Promise<ContributionScheduleView> {
    const record = await this.repository.create(orgId, {
      groupId: input.groupId,
      name: input.name,
      frequency: input.frequency,
      amountExpected: BigInt(input.amountExpected),
      startDate: new Date(input.startDate),
      endDate: input.endDate ? new Date(input.endDate) : undefined,
    });
    return this.toView(record);
  }

  async update(orgId: string, scheduleId: string, input: UpdateContributionScheduleServiceInput): Promise<ContributionScheduleView> {
    const record = await this.repository.update(orgId, scheduleId, {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.frequency !== undefined ? { frequency: input.frequency } : {}),
      ...(input.amountExpected !== undefined ? { amountExpected: BigInt(input.amountExpected) } : {}),
      ...(input.startDate !== undefined ? { startDate: new Date(input.startDate) } : {}),
      ...(input.endDate !== undefined ? { endDate: input.endDate ? new Date(input.endDate) : null } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    });
    if (!record) {
      throw new ContributionScheduleNotFoundError();
    }
    return this.toView(record);
  }

  private toView = (record: ContributionScheduleRecord): ContributionScheduleView => ({
    id: record.id,
    orgId: record.orgId,
    groupId: record.groupId,
    name: record.name,
    frequency: record.frequency,
    amountExpected: bigintToSafeNumber(record.amountExpected),
    startDate: record.startDate,
    endDate: record.endDate,
    status: record.status,
    createdAt: record.createdAt,
    updatedAt: record.updatedAt,
  });
}
