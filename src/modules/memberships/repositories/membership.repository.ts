import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { MembershipStatus, MembershipSummaryRecord } from '../domain/membership.types';

export interface ListMembershipsFilter {
  status?: MembershipStatus;
  roleKey?: string;
  groupId?: string;
  q?: string;
  page: number;
  pageSize: number;
}

function personAndAccountSearch(orgId: string, raw: string): Prisma.MembershipWhereInput {
  const term = raw.trim();
  const digits = term.replace(/[\s-]/g, '');
  return {
    OR: [
      { user: { fullName: { contains: term, mode: 'insensitive' as const } } },
      { user: { email: { contains: term, mode: 'insensitive' as const } } },
      { user: { phone: { contains: digits.length > 0 ? digits : term } } },
      { ownedAccounts: { some: { orgId, accountNumber: { contains: digits.length > 0 ? digits : term } } } },
    ],
  };
}

const MEMBERSHIP_SUMMARY_INCLUDE = {
  user: true,
  role: { select: { key: true } },
  org: { select: { name: true } },
  group: { select: { name: true } },
  ownedAccounts: { select: { accountNumber: true, accountType: true } },
} as const;

/**
 * Every method here takes an explicit `tx` (either the request's RLS-scoped
 * tenant transaction, via TenantContextService.getClient(), or the
 * platform_bypass connection for the rare cross-org/no-tenant-session paths) —
 * this repository doesn't decide which connection is appropriate, the calling
 * service does, per route (see MembershipsService).
 */
@Injectable()
export class MembershipRepository {
  async list(
    tx: Prisma.TransactionClient,
    orgId: string,
    filter: ListMembershipsFilter,
  ): Promise<{ items: MembershipSummaryRecord[]; total: number }> {
    const where: Prisma.MembershipWhereInput = {
      orgId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.roleKey ? { role: { key: filter.roleKey } } : {}),
      ...(filter.groupId ? { groupId: filter.groupId } : {}),
      ...(filter.q ? personAndAccountSearch(orgId, filter.q) : {}),
    };

    const [rows, total] = await Promise.all([
      tx.membership.findMany({
        where,
        include: MEMBERSHIP_SUMMARY_INCLUDE,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.membership.count({ where }),
    ]);

    return { items: rows.map(this.toSummary), total };
  }

  async findById(tx: Prisma.TransactionClient, orgId: string, membershipId: string): Promise<MembershipSummaryRecord | null> {
    const row = await tx.membership.findFirst({
      where: { id: membershipId, orgId },
      include: MEMBERSHIP_SUMMARY_INCLUDE,
    });
    return row ? this.toSummary(row) : null;
  }

  async findByOrgAndUser(tx: Prisma.TransactionClient, orgId: string, userId: string): Promise<MembershipSummaryRecord | null> {
    const row = await tx.membership.findFirst({
      where: { orgId, userId },
      include: MEMBERSHIP_SUMMARY_INCLUDE,
    });
    return row ? this.toSummary(row) : null;
  }

  async create(tx: Prisma.TransactionClient, orgId: string, userId: string, roleId: string): Promise<MembershipSummaryRecord> {
    const row = await tx.membership.create({
      data: { orgId, userId, roleId },
      include: MEMBERSHIP_SUMMARY_INCLUDE,
    });
    return this.toSummary(row);
  }

  /** Reactivates a previously-`left` membership rather than creating a duplicate row (unique on orgId+userId). */
  async reactivateOrCreate(
    tx: Prisma.TransactionClient,
    orgId: string,
    userId: string,
    roleId: string,
  ): Promise<MembershipSummaryRecord> {
    const row = await tx.membership.upsert({
      where: { orgId_userId: { orgId, userId } },
      update: { roleId, status: 'active', leftAt: null, joinedAt: new Date() },
      create: { orgId, userId, roleId },
      include: MEMBERSHIP_SUMMARY_INCLUDE,
    });
    return this.toSummary(row);
  }

  async updateStatus(
    tx: Prisma.TransactionClient,
    membershipId: string,
    status: MembershipStatus,
  ): Promise<MembershipSummaryRecord> {
    const row = await tx.membership.update({
      where: { id: membershipId },
      data: { status, leftAt: status === 'left' ? new Date() : null },
      include: MEMBERSHIP_SUMMARY_INCLUDE,
    });
    return this.toSummary(row);
  }

  async updateRole(tx: Prisma.TransactionClient, membershipId: string, roleId: string): Promise<MembershipSummaryRecord> {
    const row = await tx.membership.update({
      where: { id: membershipId },
      data: { roleId },
      include: MEMBERSHIP_SUMMARY_INCLUDE,
    });
    return this.toSummary(row);
  }

  /** `groupId: null` un-assigns — a membership going back to ungrouped/org-wide. */
  async updateGroup(tx: Prisma.TransactionClient, membershipId: string, groupId: string | null): Promise<MembershipSummaryRecord> {
    const row = await tx.membership.update({
      where: { id: membershipId },
      data: { groupId },
      include: MEMBERSHIP_SUMMARY_INCLUDE,
    });
    return this.toSummary(row);
  }

  private toSummary(row: {
    id: string;
    orgId: string;
    userId: string;
    roleId: string;
    groupId: string | null;
    status: string;
    joinedAt: Date;
    leftAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    user: { fullName: string; email: string | null; phone: string | null; memberCode?: string; status?: string };
    role: { key: string };
    org: { name: string };
    group: { name: string } | null;
    ownedAccounts?: { accountNumber: string; accountType: string }[];
  }): MembershipSummaryRecord {
    const savingsAccount = row.ownedAccounts?.find((a) => a.accountType === 'member_savings');
    return {
      id: row.id,
      orgId: row.orgId,
      userId: row.userId,
      roleId: row.roleId,
      roleKey: row.role.key,
      status: row.status as MembershipStatus,
      joinedAt: row.joinedAt,
      leftAt: row.leftAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      fullName: row.user.fullName,
      email: row.user.email,
      phone: row.user.phone,
      memberCode: row.user.memberCode,
      userStatus: row.user.status,
      accountNumber: savingsAccount?.accountNumber ?? null,
      orgName: row.org.name,
      groupId: row.groupId,
      groupName: row.group?.name ?? null,
    };
  }
}
