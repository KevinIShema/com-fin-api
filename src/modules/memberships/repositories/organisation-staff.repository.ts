import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { MembershipStatus, MembershipSummaryRecord } from '../domain/membership.types';

export interface ListStaffFilter {
  status?: MembershipStatus;
  roleKey?: string;
  q?: string;
}

/**
 * Mirrors MembershipRepository's shape exactly (same method signatures, same
 * `tx`-passed-in pattern) so MembershipsService can treat "which table" as an
 * internal routing detail. The one structural difference: `organisation_staff.user_id`
 * is globally UNIQUE (enforced by the DB, independent of RLS — see the
 * migration's doc comment), so there is no per-org "list" pagination concern
 * here the way there conceptually could be for memberships; a given user can
 * only ever appear in at most one org's staff roster at all.
 */
@Injectable()
export class OrganisationStaffRepository {
  async listForOrg(tx: Prisma.TransactionClient, orgId: string, filter: ListStaffFilter): Promise<MembershipSummaryRecord[]> {
    const where: Prisma.OrganisationStaffWhereInput = {
      orgId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.roleKey ? { role: { key: filter.roleKey } } : {}),
      ...(filter.q ? { user: { fullName: { contains: filter.q, mode: 'insensitive' as const } } } : {}),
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

  /** Global — a user can be staff at (at most) one org anywhere, so this doesn't take an orgId. */
  async findByUserId(tx: Prisma.TransactionClient, userId: string): Promise<MembershipSummaryRecord | null> {
    const row = await tx.organisationStaff.findUnique({
      where: { userId },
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

  async updateStatus(tx: Prisma.TransactionClient, staffId: string, status: MembershipStatus): Promise<MembershipSummaryRecord> {
    const row = await tx.organisationStaff.update({
      where: { id: staffId },
      data: { status, leftAt: status === 'left' ? new Date() : null },
      include: { user: true, role: { select: { key: true } }, org: { select: { name: true } } },
    });
    return this.toSummary(row);
  }

  /** "Transfer" for staff is simpler than for members: there's only ever one row, so it just moves org/role in place. */
  async moveOrgAndRole(
    tx: Prisma.TransactionClient,
    staffId: string,
    toOrgId: string,
    roleId: string,
  ): Promise<MembershipSummaryRecord> {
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
    user: { fullName: string; email: string | null; phone: string | null };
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
      orgName: row.org.name,
      // Groups scope plain members only (Membership.groupId) — organisation
      // staff (org_admin/treasurer/secretary) have no group concept.
      groupId: null,
      groupName: null,
    };
  }
}
