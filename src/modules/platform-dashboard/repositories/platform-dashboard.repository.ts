import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PlatformBypassPrismaService } from '../../../common/prisma/platform-bypass-prisma.service';

export interface PlatformDashboardBreakdownRecord {
  byDistrict: { district: string; count: number }[];
  byGroupType: { groupType: string; count: number }[];
  monthlyGrowth: { month: string; count: number }[];
}

export interface PlatformDashboardSummaryRecord {
  totalOrganisations: number;
  activeOrganisations: number;
  suspendedOrganisations: number;
  pendingOrganisations: number;
  newOrganisationsThisMonth: number;
  totalRegisteredUsers: number;
  totalMemberships: number;
  activeMemberships: number;
  totalTransactions: number;
  totalSavingsUnderManagement: string;
  asOf: string;
}

/**
 * Cross-org aggregate counts for the platform panel's dashboard. Organisation
 * and User counts need no bypass (neither table is RLS'd); Membership and
 * Transaction counts, and the savings-under-management sum (aggregated over
 * `ledger_entry`, which IS RLS'd), need PlatformBypassPrismaService — one of
 * its documented legitimate consumers.
 */
@Injectable()
export class PlatformDashboardRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformBypass: PlatformBypassPrismaService,
  ) {}

  async getSummary(): Promise<PlatformDashboardSummaryRecord> {
    const startOfMonth = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1));

    const [
      totalOrganisations,
      activeOrganisations,
      suspendedOrganisations,
      pendingOrganisations,
      newOrganisationsThisMonth,
      totalRegisteredUsers,
      totalMemberships,
      activeMemberships,
      totalTransactions,
      savingsRows,
    ] = await Promise.all([
      this.prisma.organisation.count(),
      this.prisma.organisation.count({ where: { status: 'active' } }),
      this.prisma.organisation.count({ where: { status: 'suspended' } }),
      this.prisma.organisation.count({ where: { status: 'pending' } }),
      this.prisma.organisation.count({ where: { createdAt: { gte: startOfMonth } } }),
      this.prisma.user.count(),
      this.platformBypass.membership.count(),
      this.platformBypass.membership.count({ where: { status: 'active' } }),
      this.platformBypass.transaction.count(),
      this.platformBypass.$queryRaw<{ total: bigint | null }[]>`
        SELECT COALESCE(SUM(CASE WHEN le.direction = 'credit' THEN le.amount ELSE -le.amount END), 0) AS total
        FROM ledger_entry le
        JOIN account a ON a.id = le.account_id
        WHERE a.account_type = 'member_savings'
      `,
    ]);

    return {
      totalOrganisations,
      activeOrganisations,
      suspendedOrganisations,
      pendingOrganisations,
      newOrganisationsThisMonth,
      totalRegisteredUsers,
      totalMemberships,
      activeMemberships,
      totalTransactions,
      totalSavingsUnderManagement: (savingsRows[0]?.total ?? 0n).toString(),
      asOf: new Date().toISOString(),
    };
  }

  /**
   * Real, minimal analytics — flat district/group-type breakdowns of non-archived
   * orgs. Deliberately no charting/heatmap/cohort work here (see plan doc): this
   * is the "don't build fancy analytics yet" precedent already set on this
   * project, just enough to replace the /analytics placeholder with real data.
   */
  async getBreakdown(): Promise<PlatformDashboardBreakdownRecord> {
    const [byDistrictRows, byGroupTypeRows, monthlyGrowthRows] = await Promise.all([
      this.prisma.organisation.groupBy({
        by: ['district'],
        where: { status: { not: 'archived' } },
        _count: { _all: true },
      }),
      this.prisma.organisation.groupBy({
        by: ['groupType'],
        where: { status: { not: 'archived' } },
        _count: { _all: true },
      }),
      // Last 12 months, oldest first — generate_series fills in months with zero
      // registrations rather than skipping them, so the line has no false gaps.
      this.prisma.$queryRaw<{ month: string; count: bigint }[]>`
        SELECT to_char(months.month, 'YYYY-MM') AS month, COUNT(o.id)::bigint AS count
        FROM generate_series(
          date_trunc('month', now()) - interval '11 months',
          date_trunc('month', now()),
          interval '1 month'
        ) AS months(month)
        LEFT JOIN "organisation" o
          ON date_trunc('month', o.created_at) = months.month AND o.status != 'archived'
        GROUP BY months.month
        ORDER BY months.month
      `,
    ]);

    return {
      byDistrict: byDistrictRows
        .map((row) => ({ district: row.district, count: row._count._all }))
        .sort((a, b) => b.count - a.count),
      byGroupType: byGroupTypeRows
        .map((row) => ({ groupType: row.groupType, count: row._count._all }))
        .sort((a, b) => b.count - a.count),
      monthlyGrowth: monthlyGrowthRows.map((row) => ({ month: row.month, count: Number(row.count) })),
    };
  }
}
