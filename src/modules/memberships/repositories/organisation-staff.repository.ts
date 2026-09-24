import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { MembershipStatus, MembershipSummaryRecord } from '../domain/membership.types';

export interface ListStaffFilter {
  status?: MembershipStatus;
  roleKey?: string;
  q?: string;
}

function personSearch(raw: string): Prisma.OrganisationStaffWhereInput {
  const term = raw.trim();
  const digits = term.replace(/[\s-]/g, '');
  return {
    user: {
      OR: [
        { fullName: { contains: term, mode: 'insensitive' as const } },
        { email: { contains: term, mode: 'insensitive' as const } },
        { phone: { contains: digits.length > 0 ? digits : term } },
      ],
    },
  };
}

/**
 * Mirrors MembershipRepository's shape exactly (same method signatures, same
 * `tx`-passed-in pattern) so MembershipsService can treat "which table" as an
 * internal routing detail. `organisation_staff` is unique per (org_id,
 * user_id) — same shape as `membership` — so a given user can appear in any
 * number of orgs' staff rosters, one row each.
 */
@Injectable()
export class OrganisationStaffRepository {
  async listForOrg(tx: Prisma.TransactionClient, orgId: string, filter: ListStaffFilter): Promise<MembershipSummaryRecord[]> {
    const where: Prisma.OrganisationStaffWhereInput = {
      orgId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.roleKey ? { role: { key: filter.roleKey } } : {}),
      ...(filter.q ? personSearch(filter.q) : {}),
    };
    const rows = await tx.organisationStaff.findMany({
      where,
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(this.toSummary);
  }

  async findById(tx: Prisma.TransactionClient, orgId: string, staffId: string): Promise<MembershipSummaryRecord | null> {
    const row = await tx.organisationStaff.findFirst({
      where: { id: staffId, orgId },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return row ? this.toSummary(row) : null;
  }

  /** Every org this user is (or was) staff of — used for admin/support tooling, not as a blocking check. */
  async findByUserId(tx: Prisma.TransactionClient, userId: string): Promise<MembershipSummaryRecord[]> {
    const rows = await tx.organisationStaff.findMany({
      where: { userId },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return rows.map(this.toSummary);
  }

  /** This user's staff row in this specific org, if any (active or previously left). */
  async findByOrgAndUser(tx: Prisma.TransactionClient, orgId: string, userId: string): Promise<MembershipSummaryRecord | null> {
    const row = await tx.organisationStaff.findUnique({
      where: { orgId_userId: { orgId, userId } },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return row ? this.toSummary(row) : null;
  }

  async create(tx: Prisma.TransactionClient, orgId: string, userId: string, roleId: string): Promise<MembershipSummaryRecord> {
    const row = await tx.organisationStaff.create({
      data: { orgId, userId, roleId },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return this.toSummary(row);
  }

  /** Creates a fresh staff assignment, or reactivates a prior one for the same (org, user) pair — mirrors MembershipRepository.reactivateOrCreate. */
  async attachOrReactivate(tx: Prisma.TransactionClient, orgId: string, userId: string, roleId: string): Promise<MembershipSummaryRecord> {
    const row = await tx.organisationStaff.upsert({
      where: { orgId_userId: { orgId, userId } },
      update: { roleId, status: 'active', leftAt: null, joinedAt: new Date() },
      create: { orgId, userId, roleId },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return this.toSummary(row);
  }

  async updateStatus(tx: Prisma.TransactionClient, staffId: string, status: MembershipStatus): Promise<MembershipSummaryRecord> {
    const row = await tx.organisationStaff.update({
      where: { id: staffId },
      data: { status, leftAt: status === 'left' ? new Date() : null },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return this.toSummary(row);
  }

  /**
   * Moves this one staff row (identified by id) to a different org/role — the
   * other orgs this user staffs, if any, are untouched. If the user already
   * has a (possibly 'left') row at the target org, that row is reactivated in
   * place and the source row is retired instead of moved: a plain in-place
   * `orgId` update would otherwise collide with the target org's own
   * (org_id, user_id) unique constraint and surface as a raw DB error.
   */
  async moveOrgAndRole(
    tx: Prisma.TransactionClient,
    staffId: string,
    toOrgId: string,
    roleId: string,
  ): Promise<MembershipSummaryRecord> {
    const source = await tx.organisationStaff.findUniqueOrThrow({ where: { id: staffId } });
    const collidingTarget =
      source.orgId === toOrgId
        ? null
        : await tx.organisationStaff.findUnique({ where: { orgId_userId: { orgId: toOrgId, userId: source.userId } } });

    if (collidingTarget) {
      await tx.organisationStaff.update({ where: { id: staffId }, data: { status: 'left', leftAt: new Date() } });
      const row = await tx.organisationStaff.update({
        where: { id: collidingTarget.id },
        data: { roleId, status: 'active', leftAt: null, joinedAt: new Date() },
        include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
      });
      return this.toSummary(row);
    }

    const row = await tx.organisationStaff.update({
      where: { id: staffId },
      data: { orgId: toOrgId, roleId, status: 'active', leftAt: null, joinedAt: new Date() },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return this.toSummary(row);
  }

  private toSummary(row: {
    id: string;
    orgId: string;
    userId: string;
    roleId: string;
    status: string;
    joinedAt: Date;
    leftAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    user: { fullName: string; email: string | null; phone: string | null; memberCode?: string; status?: string };
    role: { key: string };
    org: { name: string };
  }): MembershipSummaryRecord {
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
      orgName: row.org.name,
      // Groups scope plain members only (Membership.groupId) — organisation
      // staff (org_admin/treasurer/secretary) have no group concept.
      groupId: null,
      groupName: null,
    };
  }
}
