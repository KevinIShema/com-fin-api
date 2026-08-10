import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { AttendanceRecord, AttendanceStatus, MeetingRecord, MeetingStatus } from '../domain/meeting.types';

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
  location?: string | null;
  agenda?: string | null;
  minutes?: string | null;
  status?: MeetingStatus;
}

export interface AttendanceUpsertInput {
  membershipId: string;
  status: AttendanceStatus;
}

@Injectable()
export class MeetingRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListMeetingsFilter): Promise<{ items: MeetingRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const [rows, total] = await Promise.all([
      tx.meeting.findMany({
        where: { orgId },
        orderBy: { scheduledAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.meeting.count({ where: { orgId } }),
    ]);
    return { items: rows.map(this.toMeetingRecord), total };
  }

  async findById(orgId: string, meetingId: string): Promise<MeetingRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.meeting.findFirst({ where: { id: meetingId, orgId } });
    return row ? this.toMeetingRecord(row) : null;
  }

  async findNextScheduled(orgId: string): Promise<MeetingRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.meeting.findFirst({
      where: { orgId, status: 'scheduled', scheduledAt: { gte: new Date() } },
      orderBy: { scheduledAt: 'asc' },
    });
    return row ? this.toMeetingRecord(row) : null;
  }

  async create(orgId: string, input: CreateMeetingInput): Promise<MeetingRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.meeting.create({
      data: {
        orgId,
        scheduledAt: input.scheduledAt,
        location: input.location ?? null,
        agenda: input.agenda ?? null,
      },
    });
    return this.toMeetingRecord(row);
  }

  async update(orgId: string, meetingId: string, input: UpdateMeetingInput): Promise<MeetingRecord> {
    const tx = this.tenantContext.getClient();
    const existing = await tx.meeting.findFirst({ where: { id: meetingId, orgId } });
    if (!existing) {
      throw new Error('Meeting not found.');
    }
    const finalizedAt =
      input.status === 'completed' ? (existing.finalizedAt ?? new Date()) : existing.finalizedAt;
    const row = await tx.meeting.update({
      where: { id: meetingId },
      data: {
        ...(input.scheduledAt !== undefined ? { scheduledAt: input.scheduledAt } : {}),
        ...(input.location !== undefined ? { location: input.location } : {}),
        ...(input.agenda !== undefined ? { agenda: input.agenda } : {}),
        ...(input.minutes !== undefined ? { minutes: input.minutes } : {}),
        ...(input.status !== undefined ? { status: input.status, finalizedAt } : {}),
      },
    });
    return this.toMeetingRecord(row);
  }

  async listAttendance(orgId: string, meetingId: string): Promise<AttendanceRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.attendance.findMany({
      where: { orgId, meetingId },
      include: { membership: { include: { user: true } } },
      orderBy: { recordedAt: 'asc' },
    });
    return rows.map((row) => this.toAttendanceRecord(row));
  }

  async upsertAttendance(orgId: string, meetingId: string, records: AttendanceUpsertInput[]): Promise<AttendanceRecord[]> {
    const tx = this.tenantContext.getClient();
    await Promise.all(
      records.map((record) =>
        tx.attendance.upsert({
          where: { meetingId_membershipId: { meetingId, membershipId: record.membershipId } },
          create: {
            orgId,
            meetingId,
            membershipId: record.membershipId,
            status: record.status,
          },
          update: { status: record.status, recordedAt: new Date() },
        }),
      ),
    );
    return this.listAttendance(orgId, meetingId);
  }

  async findRsvpsForMember(orgId: string, membershipId: string, meetingIds: string[]) {
    if (meetingIds.length === 0) return [];
    const tx = this.tenantContext.getClient();
    return tx.meetingRsvp.findMany({
      where: { orgId, membershipId, meetingId: { in: meetingIds } },
    });
  }

  async findAttendanceForMember(orgId: string, membershipId: string, meetingIds: string[]) {
    if (meetingIds.length === 0) return [];
    const tx = this.tenantContext.getClient();
    return tx.attendance.findMany({
      where: { orgId, membershipId, meetingId: { in: meetingIds } },
    });
  }

  async upsertRsvp(orgId: string, meetingId: string, membershipId: string, status: string): Promise<void> {
    const tx = this.tenantContext.getClient();
    await tx.meetingRsvp.upsert({
      where: { meetingId_membershipId: { meetingId, membershipId } },
      create: { orgId, meetingId, membershipId, status },
      update: { status },
    });
  }

  async listMemberAttendanceSummary(orgId: string, membershipId: string) {
    const tx = this.tenantContext.getClient();
    return tx.attendance.findMany({
      where: {
        orgId,
        membershipId,
        meeting: { status: 'completed', finalizedAt: { not: null } },
      },
      select: { status: true },
    });
  }

  private toMeetingRecord(row: {
    id: string;
    orgId: string;
    scheduledAt: Date;
    location: string | null;
    agenda: string | null;
    minutes?: string | null;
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
      minutes: row.minutes ?? null,
      status: row.status as MeetingStatus,
      finalizedAt: row.finalizedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private toAttendanceRecord(row: {
    id: string;
    orgId: string;
    meetingId: string;
    membershipId: string;
    status: string;
    recordedAt: Date;
    membership: { user: { fullName: string } };
  }): AttendanceRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      meetingId: row.meetingId,
      membershipId: row.membershipId,
      memberFullName: row.membership.user.fullName,
      status: row.status as AttendanceStatus,
      recordedAt: row.recordedAt,
    };
  }
}
