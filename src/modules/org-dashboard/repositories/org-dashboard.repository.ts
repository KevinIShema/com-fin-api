import { Injectable } from '@nestjs/common';
import { bigintToSafeNumber } from '../../../common/money/bigint-number';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';

export interface OrgDashboardSummaryRecord {
  totalMembers: number;
  activeMembers: number;
  newMembersThisMonth: number;
  savingsToday: number;
  savingsThisMonth: number;
  savingsTotal: number;
  upcomingMeetingsCount: number;
  nextMeetingAt: string | null;
  attendanceRatePercent: number;
  pendingApprovalsCount: number;
  pendingLoanApplicationsCount: number;
  pendingLoanRepaymentsCount: number;
  openObligationsCount: number;
  overdueObligationsCount: number;
}

@Injectable()
export class OrgDashboardRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async getSummary(orgId: string): Promise<OrgDashboardSummaryRecord> {
    const tx = this.tenantContext.getClient();
    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));

    const [
      totalMembers,
      activeMembers,
      newMembersThisMonth,
      savingsTodayAgg,
      savingsThisMonthAgg,
      savingsTotalAgg,
      pendingApprovalsCount,
      upcomingMeetingsCount,
      nextMeeting,
      recentCompleted,
      pendingLoanApplicationsCount,
      pendingLoanRepaymentsCount,
      openObligationsCount,
      overdueObligationsCount,
    ] = await Promise.all([
      tx.membership.count({ where: { orgId } }),
      tx.membership.count({ where: { orgId, status: 'active' } }),
      tx.membership.count({ where: { orgId, joinedAt: { gte: startOfMonth } } }),
      tx.paymentClaim.aggregate({
        where: { orgId, status: 'verified', reviewedAt: { gte: startOfToday } },
        _sum: { claimedAmount: true },
      }),
      tx.paymentClaim.aggregate({
        where: { orgId, status: 'verified', reviewedAt: { gte: startOfMonth } },
        _sum: { claimedAmount: true },
      }),
      tx.paymentClaim.aggregate({
        where: { orgId, status: 'verified' },
        _sum: { claimedAmount: true },
      }),
      tx.paymentClaim.count({ where: { orgId, status: 'pending' } }),
      tx.meeting.count({ where: { orgId, status: 'scheduled', scheduledAt: { gte: now } } }),
      tx.meeting.findFirst({
        where: { orgId, status: 'scheduled', scheduledAt: { gte: now } },
        orderBy: { scheduledAt: 'asc' },
        select: { scheduledAt: true },
      }),
      tx.meeting.findMany({
        where: { orgId, status: 'completed' },
        orderBy: { scheduledAt: 'desc' },
        take: 3,
        select: { id: true },
      }),
      tx.loanApplication.count({ where: { orgId, status: 'pending' } }),
      tx.loanRepayment.count({ where: { orgId, status: 'pending' } }),
      tx.memberObligation.count({ where: { orgId, status: { in: ['pending', 'overdue'] } } }),
      tx.memberObligation.count({ where: { orgId, status: 'overdue' } }),
    ]);

    let attendanceRatePercent = 0;
    if (recentCompleted.length > 0) {
      const attendances = await tx.attendance.findMany({
        where: { orgId, meetingId: { in: recentCompleted.map((meeting) => meeting.id) } },
        select: { status: true },
      });
      if (attendances.length > 0) {
        const present = attendances.filter((row) => row.status === 'present').length;
        attendanceRatePercent = Math.round((present / attendances.length) * 100);
      }
    }

    return {
      totalMembers,
      activeMembers,
      newMembersThisMonth,
      savingsToday: bigintToSafeNumber(savingsTodayAgg._sum.claimedAmount ?? 0n),
      savingsThisMonth: bigintToSafeNumber(savingsThisMonthAgg._sum.claimedAmount ?? 0n),
      savingsTotal: bigintToSafeNumber(savingsTotalAgg._sum.claimedAmount ?? 0n),
      upcomingMeetingsCount,
      nextMeetingAt: nextMeeting?.scheduledAt.toISOString() ?? null,
      attendanceRatePercent,
      pendingApprovalsCount,
      pendingLoanApplicationsCount,
      pendingLoanRepaymentsCount,
      openObligationsCount,
      overdueObligationsCount,
    };
  }
}
