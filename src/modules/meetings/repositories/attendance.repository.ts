import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { AttendanceRecord, AttendanceStatus } from '../domain/meeting.types';

export interface AttendanceRecordInput {
  membershipId: string;
  status: AttendanceStatus;
}

const ATTENDANCE_INCLUDE = { membership: { include: { user: { select: { fullName: true } } } } } as const;

@Injectable()
export class AttendanceRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async listForMeeting(orgId: string, meetingId: string): Promise<AttendanceRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.attendance.findMany({
      where: { orgId, meetingId },
      include: ATTENDANCE_INCLUDE,
      orderBy: { recordedAt: 'asc' },
    });
    return rows.map(this.toRecord);
  }

  /** Upserts one row per (meetingId, membershipId) — re-recording corrects a prior entry rather than duplicating it, matching the unique constraint on those two columns. */
  async recordBulk(orgId: string, meetingId: string, records: AttendanceRecordInput[]): Promise<AttendanceRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await Promise.all(
      records.map((r) =>
        tx.attendance.upsert({
          where: { meetingId_membershipId: { meetingId, membershipId: r.membershipId } },
          update: { status: r.status, recordedAt: new Date() },
          create: { orgId, meetingId, membershipId: r.membershipId, status: r.status },
          include: ATTENDANCE_INCLUDE,
        }),
      ),
    );
    return rows.map(this.toRecord);
  }

  /**
   * Across every meeting this membership has an attendance row for (i.e. was
   * ever rostered) — meetings never recorded for them don't count either way.
   */
  async summaryForMembership(orgId: string, membershipId: string): Promise<{ attendedCount: number; totalMeetings: number }> {
    const tx = this.tenantContext.getClient();
    const [totalMeetings, attendedCount] = await Promise.all([
      tx.attendance.count({ where: { orgId, membershipId } }),
      tx.attendance.count({ where: { orgId, membershipId, status: 'present' } }),
    ]);
    return { attendedCount, totalMeetings };
  }

  private toRecord(row: {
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
