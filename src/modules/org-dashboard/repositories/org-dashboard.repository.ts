import { Injectable } from '@nestjs/common';
import { bigintToSafeNumber } from '../../../common/money/bigint-number';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';

export interface OrgDashboardSummaryRecord {
  totalMembers: number;
  activeMembers: number;
  newMembersThisMonth: number;
  memberGrowthPercent: number;
  savingsToday: number;
  savingsTodayContributorsCount: number;
  savingsThisMonth: number;
  savingsThisMonthTrendPercent: number;
  savingsTotal: number;
  upcomingMeetingsCount: number;
  nextMeetingAt: string | null;
  attendanceRatePercent: number;
  pendingApprovalsCount: number;
  pendingLoanApplicationsCount: number;
  pendingLoanRepaymentsCount: number;
  repaymentsDueTodayCount: number;
  openObligationsCount: number;
  overdueObligationsCount: number;
  loansIssuedCount: number;
  loansIssuedAmount: number;
  loansOutstandingAmount: number;
  loansRepaidAmount: number;
  activeLoansCount: number;
  finesCollectedAmount: number;
  finesOutstandingAmount: number;
  latestLoanActivityAt: string | null;
}

@Injectable()
export class OrgDashboardRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async getSummary(orgId: string): Promise<OrgDashboardSummaryRecord> {
    const tx = this.tenantContext.getClient();
    const now = new Date();
    const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
    const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const startOfTomorrow = new Date(startOfToday.getTime() + 24 * 60 * 60 * 1000);
    // Last month's savings over the same elapsed span (day 1 through "now") — used to gauge this month's pace.
    const startOfLastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
    const lastMonthComparablePoint = new Date(
      Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - 1,
        now.getUTCDate(),
        now.getUTCHours(),
        now.getUTCMinutes(),
        now.getUTCSeconds(),
      ),
    );

    const [
      totalMembers,
      activeMembers,
      newMembersThisMonth,
      membersAtStartOfMonth,
      savingsTodayAgg,
      savingsTodayContributors,
      savingsThisMonthAgg,
      savingsLastMonthComparableAgg,
      savingsTotalAgg,
      pendingApprovalsCount,
      upcomingMeetingsCount,
      nextMeeting,
      recentCompleted,
      pendingLoanApplicationsCount,
      pendingLoanRepaymentsCount,
      repaymentsDueTodayCount,
      openObligationsCount,
      overdueObligationsCount,
      issuedLoansAgg,
      openLoanInstallmentsAgg,
      verifiedRepaymentsAgg,
      activeLoanSourceIds,
      finesPaidAgg,
      openFinesAgg,
      latestLoanApplication,
      latestLoanRepayment,
      latestLoanComment,
    ] = await Promise.all([
      tx.membership.count({ where: { orgId } }),
      tx.membership.count({ where: { orgId, status: 'active' } }),
      tx.membership.count({ where: { orgId, joinedAt: { gte: startOfMonth } } }),
      tx.membership.count({ where: { orgId, joinedAt: { lt: startOfMonth } } }),
      tx.paymentClaim.aggregate({
        where: { orgId, status: 'verified', reviewedAt: { gte: startOfToday } },
        _sum: { claimedAmount: true },
      }),
      tx.paymentClaim.findMany({
        where: { orgId, status: 'verified', reviewedAt: { gte: startOfToday } },
        select: { membershipId: true },
        distinct: ['membershipId'],
      }),
      tx.paymentClaim.aggregate({
        where: { orgId, status: 'verified', reviewedAt: { gte: startOfMonth } },
        _sum: { claimedAmount: true },
      }),
      tx.paymentClaim.aggregate({
        where: { orgId, status: 'verified', reviewedAt: { gte: startOfLastMonth, lte: lastMonthComparablePoint } },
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
      tx.memberObligation.count({
        where: {
          orgId,
          obligationType: 'loan_installment',
          status: { in: ['pending', 'overdue'] },
          dueDate: { gte: startOfToday, lt: startOfTomorrow },
        },
      }),
      tx.memberObligation.count({ where: { orgId, status: { in: ['pending', 'overdue'] } } }),
      tx.memberObligation.count({ where: { orgId, status: 'overdue' } }),
      tx.loanApplication.aggregate({
        where: { orgId, resultingTransactionId: { not: null } },
        _sum: { requestedAmount: true },
        _count: { _all: true },
      }),
      tx.memberObligation.aggregate({
        where: { orgId, obligationType: 'loan_installment', status: { in: ['pending', 'overdue'] } },
        _sum: { amount: true, paidAmount: true },
      }),
      tx.loanRepayment.aggregate({
        where: { orgId, status: 'verified' },
        _sum: { amount: true },
      }),
      tx.memberObligation.findMany({
        where: { orgId, obligationType: 'loan_installment', status: { in: ['pending', 'overdue'] }, sourceId: { not: null } },
        distinct: ['sourceId'],
        select: { sourceId: true },
      }),
      tx.memberObligation.aggregate({
        where: {
          orgId,
          obligationType: { in: ['meeting_fine', 'late_fee', 'contribution_penalty'] },
        },
        _sum: { paidAmount: true },
      }),
      tx.memberObligation.aggregate({
        where: {
          orgId,
          obligationType: { in: ['meeting_fine', 'late_fee', 'contribution_penalty'] },
          status: { in: ['pending', 'overdue'] },
        },
        _sum: { amount: true, paidAmount: true },
      }),
      tx.loanApplication.findFirst({
        where: { orgId },
        orderBy: { updatedAt: 'desc' },
        select: { updatedAt: true },
      }),
      tx.loanRepayment.findFirst({
        where: { orgId },
        orderBy: { updatedAt: 'desc' },
        select: { updatedAt: true },
      }),
      tx.loanApplicationComment.findFirst({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        select: { createdAt: true },
      }),
    ]);

    const savingsThisMonth = bigintToSafeNumber(savingsThisMonthAgg._sum.claimedAmount ?? 0n);
    const savingsLastMonthComparable = bigintToSafeNumber(savingsLastMonthComparableAgg._sum.claimedAmount ?? 0n);

    const memberGrowthPercent =
      membersAtStartOfMonth > 0
        ? Math.round(((totalMembers - membersAtStartOfMonth) / membersAtStartOfMonth) * 100)
        : totalMembers > 0
          ? 100
          : 0;

    const savingsThisMonthTrendPercent =
      savingsLastMonthComparable > 0
        ? Math.round(((savingsThisMonth - savingsLastMonthComparable) / savingsLastMonthComparable) * 1000) / 10
        : savingsThisMonth > 0
          ? 100
          : 0;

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

    const latestLoanActivityAt = [
      latestLoanApplication?.updatedAt,
      latestLoanRepayment?.updatedAt,
      latestLoanComment?.createdAt,
    ]
      .filter((value): value is Date => Boolean(value))
      .sort((a, b) => b.getTime() - a.getTime())[0];

    const openLoanAmount = bigintToSafeNumber(openLoanInstallmentsAgg._sum.amount ?? 0n);
    const openLoanPaid = bigintToSafeNumber(openLoanInstallmentsAgg._sum.paidAmount ?? 0n);
    const openFineAmount = bigintToSafeNumber(openFinesAgg._sum.amount ?? 0n);
    const openFinePaid = bigintToSafeNumber(openFinesAgg._sum.paidAmount ?? 0n);

    return {
      totalMembers,
      activeMembers,
      newMembersThisMonth,
      memberGrowthPercent,
      savingsToday: bigintToSafeNumber(savingsTodayAgg._sum.claimedAmount ?? 0n),
      savingsTodayContributorsCount: savingsTodayContributors.length,
      savingsThisMonth,
      savingsThisMonthTrendPercent,
      savingsTotal: bigintToSafeNumber(savingsTotalAgg._sum.claimedAmount ?? 0n),
      upcomingMeetingsCount,
      nextMeetingAt: nextMeeting?.scheduledAt.toISOString() ?? null,
      attendanceRatePercent,
      pendingApprovalsCount,
      pendingLoanApplicationsCount,
      pendingLoanRepaymentsCount,
      repaymentsDueTodayCount,
      openObligationsCount,
      overdueObligationsCount,
      loansIssuedCount: issuedLoansAgg._count._all,
      loansIssuedAmount: bigintToSafeNumber(issuedLoansAgg._sum.requestedAmount ?? 0n),
      loansOutstandingAmount: Math.max(0, openLoanAmount - openLoanPaid),
      loansRepaidAmount: bigintToSafeNumber(verifiedRepaymentsAgg._sum.amount ?? 0n),
      activeLoansCount: activeLoanSourceIds.length,
      finesCollectedAmount: bigintToSafeNumber(finesPaidAgg._sum.paidAmount ?? 0n),
      finesOutstandingAmount: Math.max(0, openFineAmount - openFinePaid),
      latestLoanActivityAt: latestLoanActivityAt?.toISOString() ?? null,
    };
  }
}
