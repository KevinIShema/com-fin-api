import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PlatformBypassPrismaService } from '../../common/prisma/platform-bypass-prisma.service';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { PasswordService } from '../auth/password.service';
import { AccountService } from '../ledger/account.service';
import { MembershipRepository } from './repositories/membership.repository';
import { OrganisationStaffRepository } from './repositories/organisation-staff.repository';
import {
  InvalidRoleKeyError,
  MemberIdentifierAlreadyInUseError,
  MemberIdentifierNotFoundError,
  MembershipAlreadyExistsError,
  MembershipNotFoundError,
  StaffAlreadyAssignedElsewhereError,
  StaffEmailRequiredError,
} from './domain/membership.errors';
import { isStaffRoleKey } from './domain/membership.types';
import type { MemberProfileRecord, MembershipStatus, MembershipSummaryRecord } from './domain/membership.types';

export interface ListMembersFilter {
  status?: MembershipStatus;
  roleKey?: string;
  groupId?: string;
  q?: string;
  page: number;
  pageSize: number;
}

export interface RegisterMemberInput {
  fullName: string;
  email?: string;
  phone?: string;
  preferredLanguage?: 'en' | 'rw';
  roleKey: string;
  initialPassword?: string;
}

export interface RegisterMemberResult {
  membership: MembershipSummaryRecord;
  temporaryPassword?: string;
}

/**
 * Routes every operation to `Membership` (com-fin-member-app, multi-org,
 * 'member' role only) or `OrganisationStaff` (com-fin-admin, org_admin/
 * treasurer/secretary, ONE org per account) based on the roleKey involved —
 * see membership.types.ts's STAFF_ROLE_KEYS. `list`/status-change/get-profile
 * operate on a person by id without knowing in advance which table they're
 * in, so those check both.
 */
@Injectable()
export class MembershipsService {
  constructor(
    private readonly platformBypass: PlatformBypassPrismaService,
    private readonly tenantContext: TenantContextService,
    private readonly membershipRepository: MembershipRepository,
    private readonly organisationStaffRepository: OrganisationStaffRepository,
    private readonly passwordService: PasswordService,
    private readonly accountService: AccountService,
  ) {}

  /**
   * The combined org roster (staff + members) — fetched unpaginated from each
   * table (both filtered at the DB level) and merged/paginated in memory.
   * Correct DB-level pagination across a UNION of two differently-shaped
   * tables is real complexity for no real benefit at this domain's scale
   * (community savings groups — tens of people, not thousands).
   */
  async list(orgId: string, filter: ListMembersFilter): Promise<{ items: MembershipSummaryRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    // Organisation staff have no group concept — a groupId filter can never
    // match a staff row, so skip that query entirely rather than fetching
    // rows that would just be silently ignored by the filter.
    const [staffRows, memberRows] = await Promise.all([
      filter.groupId ? Promise.resolve([]) : this.organisationStaffRepository.listForOrg(tx, orgId, filter),
      this.membershipRepository.list(tx, orgId, {
        status: filter.status,
        roleKey: filter.roleKey,
        groupId: filter.groupId,
        q: filter.q,
        page: 1,
        pageSize: Number.MAX_SAFE_INTEGER,
      }),
    ]);
    const combined = [...staffRows, ...memberRows.items].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    const start = (filter.page - 1) * filter.pageSize;
    return { items: combined.slice(start, start + filter.pageSize), total: combined.length };
  }

  /**
   * Only ordinary members can belong to a group — organisation staff have no
   * group concept at all, so this throws MembershipNotFoundError for a staff
   * id rather than silently no-opping (matching setStatus's own not-found
   * behavior for an unrecognized id).
   */
  async assignGroup(orgId: string, membershipId: string, groupId: string | null): Promise<MembershipSummaryRecord> {
    const tx = this.tenantContext.getClient();
    const membership = await this.membershipRepository.findById(tx, orgId, membershipId);
    if (!membership) throw new MembershipNotFoundError();
    return this.membershipRepository.updateGroup(tx, membershipId, groupId);
  }

  async getProfile(orgId: string, id: string): Promise<MemberProfileRecord> {
    const tx = this.tenantContext.getClient();
    const membership = await this.membershipRepository.findById(tx, orgId, id);
    if (membership) {
      return this.buildMemberProfile(tx, orgId, membership);
    }

    const staff = await this.organisationStaffRepository.findById(tx, orgId, id);
    if (staff) {
      // Staff aren't inherently savings participants — no ledger/attendance/
      // receipts unless they're ALSO separately a plain member (a different row).
      return { membership: staff, savingsAccountId: null, balance: null, recentAttendance: [], documents: [] };
    }

    throw new MembershipNotFoundError();
  }

  private async buildMemberProfile(
    tx: Prisma.TransactionClient,
    orgId: string,
    membership: MembershipSummaryRecord,
  ): Promise<MemberProfileRecord> {
    const account = await this.accountService.ensureMemberSavingsAccount(orgId, membership.id);
    const balance = await this.accountService.getBalance(orgId, account.id);

    const [attendanceRows, receiptRows] = await Promise.all([
      tx.attendance.findMany({ where: { orgId, membershipId: membership.id }, orderBy: { recordedAt: 'desc' }, take: 10 }),
      tx.receipt.findMany({ where: { orgId, issuedToMembershipId: membership.id }, orderBy: { issuedAt: 'desc' }, take: 10 }),
    ]);

    return {
      membership,
      savingsAccountId: account.id,
      balance: balance.toString(),
      recentAttendance: attendanceRows.map((row) => ({
        id: row.id,
        meetingId: row.meetingId,
        status: row.status,
        recordedAt: row.recordedAt,
      })),
      documents: receiptRows.map((row) => ({
        id: row.id,
        receiptType: row.receiptType,
        receiptNumber: row.receiptNumber,
        issuedAt: row.issuedAt,
        storageRef: row.storageRef,
      })),
    };
  }

  async register(orgId: string, input: RegisterMemberInput): Promise<RegisterMemberResult> {
    const tx = this.tenantContext.getClient();
    const staff = isStaffRoleKey(input.roleKey);
    if (staff && !input.email) {
      throw new StaffEmailRequiredError();
    }
    const role = await this.resolveRole(tx, input.roleKey);

    const identifier = input.email ?? input.phone;
    if (identifier) {
      const existing = await tx.user.findFirst({ where: { OR: [{ email: identifier }, { phone: identifier }] } });
      if (existing) {
        throw new MemberIdentifierAlreadyInUseError();
      }
    }

    const temporaryPassword = input.initialPassword ?? this.passwordService.generateTemporaryPassword();
    const passwordHash = await this.passwordService.hash(temporaryPassword);

    const user = await tx.user.create({
      data: {
        fullName: input.fullName,
        email: input.email ?? null,
        phone: input.phone ?? null,
        passwordHash,
        preferredLanguage: input.preferredLanguage ?? 'en',
      },
    });

    // A brand-new user can never already hold a staff assignment elsewhere,
    // so no uniqueness check is needed here (unlike invite(), which targets
    // existing accounts).
    const membership = staff
      ? await this.organisationStaffRepository.create(tx, orgId, user.id, role.id)
      : await this.membershipRepository.create(tx, orgId, user.id, role.id);
    return { membership, temporaryPassword: input.initialPassword ? undefined : temporaryPassword };
  }

  async invite(orgId: string, identifier: string, roleKey: string): Promise<MembershipSummaryRecord> {
    const tx = this.tenantContext.getClient();
    const staff = isStaffRoleKey(roleKey);
    const role = await this.resolveRole(tx, roleKey);

    const user = await tx.user.findFirst({ where: { OR: [{ email: identifier }, { phone: identifier }] } });
    if (!user) {
      throw new MemberIdentifierNotFoundError();
    }

    if (staff) {
      if (!user.email) {
        throw new StaffEmailRequiredError();
      }
      // Must check GLOBALLY, not on the request's own org-scoped `tx`: that
      // transaction's RLS context only has app.current_org_id set to THIS org,
      // so it cannot see a staff row belonging to a different org (the whole
      // point of the check). withUserScope() sets app.current_user_id instead,
      // which organisation_staff's RLS policy also permits — same mechanism
      // OrganisationStaffLookupRepository uses at login. Without this, the
      // conflict would only surface as a raw DB unique-constraint error (still
      // safe, just an unhandled 500 instead of a clean 409).
      const existingStaff = await this.tenantContext.withUserScope(user.id, (userScopedTx) =>
        this.organisationStaffRepository.findByUserId(userScopedTx, user.id),
      );
      if (existingStaff) {
        throw new StaffAlreadyAssignedElsewhereError();
      }
      return this.organisationStaffRepository.create(tx, orgId, user.id, role.id);
    }

    const existingMembership = await this.membershipRepository.findByOrgAndUser(tx, orgId, user.id);
    if (existingMembership && existingMembership.status === 'active') {
      throw new MembershipAlreadyExistsError();
    }
    if (existingMembership) {
      return this.membershipRepository.reactivateOrCreate(tx, orgId, user.id, role.id);
    }
    return this.membershipRepository.create(tx, orgId, user.id, role.id);
  }

  async setStatus(orgId: string, id: string, status: MembershipStatus): Promise<MembershipSummaryRecord> {
    const tx = this.tenantContext.getClient();
    const membership = await this.membershipRepository.findById(tx, orgId, id);
    if (membership) {
      return this.membershipRepository.updateStatus(tx, id, status);
    }
    const staff = await this.organisationStaffRepository.findById(tx, orgId, id);
    if (staff) {
      return this.organisationStaffRepository.updateStatus(tx, id, status);
    }
    throw new MembershipNotFoundError();
  }

  /**
   * Crosses a tenant boundary (source org -> target org), so it runs entirely on
   * the platform_bypass connection rather than the request's tenant tx — see
   * PlatformBypassPrismaService's doc comment. The caller's permission check
   * (update:Membership on the SOURCE org) already happened via the normal guard
   * chain before this service method runs.
   */
  async transfer(sourceOrgId: string, id: string, toOrgId: string, roleKey: string): Promise<MembershipSummaryRecord> {
    return this.platformBypass.$transaction(async (tx) => {
      const staffMoving = isStaffRoleKey(roleKey);
      const role = await this.resolveRole(tx, roleKey);

      const existingStaff = await this.organisationStaffRepository.findById(tx, sourceOrgId, id);
      if (existingStaff) {
        if (!staffMoving) {
          // Moving a staffer into a plain-member role elsewhere isn't a
          // "transfer" of the staff row (it would orphan the unique
          // user_id constraint's semantics) — treat it as ending the staff
          // assignment and creating a fresh membership instead.
          await this.organisationStaffRepository.updateStatus(tx, id, 'left');
          return this.membershipRepository.reactivateOrCreate(tx, toOrgId, existingStaff.userId, role.id);
        }
        return this.organisationStaffRepository.moveOrgAndRole(tx, id, toOrgId, role.id);
      }

      const source = await this.membershipRepository.findById(tx, sourceOrgId, id);
      if (!source) {
        throw new MembershipNotFoundError();
      }
      if (staffMoving) {
        const existingStaffElsewhere = await this.organisationStaffRepository.findByUserId(tx, source.userId);
        if (existingStaffElsewhere) {
          throw new StaffAlreadyAssignedElsewhereError();
        }
        await this.membershipRepository.updateStatus(tx, id, 'left');
        return this.organisationStaffRepository.create(tx, toOrgId, source.userId, role.id);
      }
      await this.membershipRepository.updateStatus(tx, id, 'left');
      return this.membershipRepository.reactivateOrCreate(tx, toOrgId, source.userId, role.id);
    });
  }

  private async resolveRole(tx: Prisma.TransactionClient, roleKey: string): Promise<{ id: string; key: string }> {
    const role = await tx.role.findFirst({ where: { key: roleKey, scope: 'organisation' } });
    if (!role) {
      throw new InvalidRoleKeyError(roleKey);
    }
    return role;
  }
}
