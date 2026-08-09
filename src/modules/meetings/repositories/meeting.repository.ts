import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { MeetingRecord } from '../domain/meeting.types';

export interface ListMeetingsFilter {
  page: number;
  pageSize: number;
}

export interface CreateMeetingInput {
  scheduledAt: Date;
  location?: string;
  agenda?: string;
}

export interface UpdateMeetingInput {
  scheduledAt?: Date;
  location?: string;
  agenda?: string;
  minutes?: string;
  status?: string;
}

@Injectable()
export class MeetingRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListMeetingsFilter): Promise<{ items: MeetingRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = { orgId };
    const [rows, total] = await Promise.all([
      tx.meeting.findMany({
        where,
        orderBy: { scheduledAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.meeting.count({ where }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  async findById(orgId: string, id: string): Promise<MeetingRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.meeting.findFirst({ where: { id, orgId } });
    return row ? this.toRecord(row) : null;
  }

  /** Soonest upcoming scheduled meeting — used by the member dashboard summary. */
  async findNextScheduled(orgId: string): Promise<MeetingRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.meeting.findFirst({
      where: { orgId, status: 'scheduled' },
      orderBy: { scheduledAt: 'asc' },
    });
    return row ? this.toRecord(row) : null;
  }

  async create(orgId: string, input: CreateMeetingInput): Promise<MeetingRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.meeting.create({
      data: { orgId, scheduledAt: input.scheduledAt, location: input.location ?? null, agenda: input.agenda ?? null },
    });
    return this.toRecord(row);
  }

  async update(id: string, input: UpdateMeetingInput): Promise<MeetingRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.meeting.update({
      where: { id },
      data: {
        scheduledAt: input.scheduledAt,
        location: input.location,
        agenda: input.agenda,
        minutes: input.minutes,
        status: input.status,
        // Finalized once status moves to 'completed' — never unset once finalized.
        finalizedAt: input.status === 'completed' ? new Date() : undefined,
      },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    scheduledAt: Date;
    location: string | null;
    agenda: string | null;
    minutes: string | null;
    status: string;
    finalizedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): MeetingRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      scheduledAt: row.scheduledAt,
      location: row.location,
      agenda: row.agenda,
      minutes: row.minutes,
      status: row.status as MeetingRecord['status'],
      finalizedAt: row.finalizedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
