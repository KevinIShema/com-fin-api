import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PlatformBypassPrismaService } from '../../../common/prisma/platform-bypass-prisma.service';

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
}
