import { Injectable } from '@nestjs/common';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { OrganisationModuleRepository } from '../organisations/repositories/organisation-module.repository';
import { MemberSavingsService } from './member-savings.service';
import { MemberMeetingsService } from './member-meetings.service';
import { MemberAttendanceService } from './member-attendance.service';
import { RotationService } from '../rotation/rotation.service';

export interface MemberDashboardSnapshotView {
  savings: Awaited<ReturnType<MemberSavingsService['getSummary']>> | null;
  nextContribution: Awaited<ReturnType<MemberSavingsService['getSchedule']>>[number] | null;
  nextMeeting: Awaited<ReturnType<MemberMeetingsService['listForMember']>>[number] | null;
  rotation: Awaited<ReturnType<MemberDashboardService['buildRotationSummary']>>;
  attendance: Awaited<ReturnType<MemberAttendanceService['getSummary']>> | null;
  recentTransactions: Awaited<ReturnType<MemberSavingsService['getContributionHistory']>>;
  announcements: [];
}

@Injectable()
export class MemberDashboardService {
  constructor(
    private readonly savingsService: MemberSavingsService,
    private readonly meetingsService: MemberMeetingsService,
    private readonly attendanceService: MemberAttendanceService,
    private readonly rotationService: RotationService,
    private readonly organisationModuleRepository: OrganisationModuleRepository,
  ) {}

  async getSnapshot(orgId: string, tenant: TenantRequestContext): Promise<MemberDashboardSnapshotView> {
    const membershipId = tenant.membershipId;
    const [savings, schedule, meetings, attendance, recentTransactions, modules] = await Promise.all([
      this.savingsService.getSummary(orgId, membershipId),
      this.savingsService.getSchedule(orgId),
      this.meetingsService.listForMember(orgId, membershipId, { page: 1, pageSize: 50 }),
      this.attendanceService.getSummary(orgId, membershipId),
      this.savingsService.getContributionHistory(orgId, membershipId, 5),
      this.organisationModuleRepository.listForOrg(orgId),
    ]);

    const upcomingMeetings = meetings
      .filter((m) => m.status === 'scheduled' && new Date(m.scheduledAt) >= new Date())
      .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());
    const nextContribution =
      schedule
        .filter((s) => s.status === 'active')
        .sort((a, b) => a.nextDueDate.getTime() - b.nextDueDate.getTime())[0] ?? null;

    const rotationEnabled = modules.some((m) => m.moduleKey === 'rotation_queue' && m.enabled);
    const rotation = rotationEnabled ? await this.buildRotationSummary(orgId, membershipId) : null;

    return {
      savings,
      nextContribution,
      nextMeeting: upcomingMeetings[0] ?? null,
      rotation,
      attendance,
      recentTransactions,
      announcements: [],
    };
  }

  async buildRotationSummary(orgId: string, membershipId: string) {
    const { items } = await this.rotationService.list(orgId, { page: 1, pageSize: 100 });
    if (items.length === 0) return null;

    const queue = items.map((entry) => ({
      membershipId: entry.membershipId,
      memberName: entry.memberFullName,
      position: entry.position,
      status: entry.status,
      scheduledPeriod: entry.scheduledPeriod,
      isCurrentMember: entry.membershipId === membershipId && entry.status === 'pending',
    }));
    const current = queue.find((e) => e.status === 'pending');
    const nextPending = items.filter((e) => e.status === 'pending').sort((a, b) => a.position - b.position)[0];

    return {
      currentMemberPosition: current?.position ?? null,
      totalPositions: queue.length,
      nextPayoutPeriod: nextPending?.scheduledPeriod ?? null,
      queue,
    };
  }
}
