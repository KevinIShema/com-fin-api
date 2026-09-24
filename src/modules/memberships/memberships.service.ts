import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomBytes, createHash } from 'node:crypto';
import { PlatformBypassPrismaService } from '../../common/prisma/platform-bypass-prisma.service';
import { generateMemberCode } from '../../common/identity/member-code';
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
  MembershipInviteAlreadyPendingError,
  MembershipInviteExpiredError,
  MembershipInviteNotFoundError,
  MembershipNotFoundError,
  StaffAlreadyAssignedElsewhereError,
  StaffEmailRequiredError,
  TermsNotAgreedError,
} from './domain/membership.errors';
import { isStaffRoleKey } from './domain/membership.types';
import type { MemberProfileRecord, MembershipStatus, MembershipSummaryRecord } from './domain/membership.types';

/** How long a member invite stays open before it must be re-sent. */
const INVITE_EXPIRY_MS = 14 * 24 * 60 * 60 * 1000;

export interface MembershipInviteRecord {
  id: string;
  orgId: string;
  orgName: string;
  roleId: string;
  roleKey: string;
  userId: string | null;
  inviteeFullName: string | null;
  contactEmail: string | null;
  contactPhone: string | null;
  status: string;
  invitedByUserId: string;
  expiresAt: Date;
  termsSnapshot: string | null;
  agreedToTermsAt: Date | null;
  acceptedAt: Date | null;
  resultingMembershipId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

const MEMBERSHIP_INVITE_INCLUDE = {
  org: { select: { name: true } },
  role: { select: { key: true } },
  user: { select: { fullName: true } },
} as const;

type MembershipInviteRow = Prisma.MembershipInviteGetPayload<{ include: typeof MEMBERSHIP_INVITE_INCLUDE }>;

function toInviteRecord(row: MembershipInviteRow): MembershipInviteRecord {
  return {
    id: row.id,
    orgId: row.orgId,
    orgName: row.org.name,
    roleId: row.roleId,
    roleKey: row.role.key,
    userId: row.userId,
    inviteeFullName: row.user?.fullName ?? null,
    contactEmail: row.contactEmail,
    contactPhone: row.contactPhone,
    status: row.status,
    invitedByUserId: row.invitedByUserId,
    expiresAt: row.expiresAt,
    termsSnapshot: row.termsSnapshot,
    agreedToTermsAt: row.agreedToTermsAt,
    acceptedAt: row.acceptedAt,
    resultingMembershipId: row.resultingMembershipId,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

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
      return { membership: staff, savingsAccountId: null, savingsAccountNumber: null, loanAccountId: null, loanAccountNumber: null, balance: null, loanBalance: null, recentAttendance: [], documents: [] };
    }

    throw new MembershipNotFoundError();
  }

  private async buildMemberProfile(
    tx: Prisma.TransactionClient,
    orgId: string,
    membership: MembershipSummaryRecord,
  ): Promise<MemberProfileRecord> {
    const account = await this.accountService.ensureMemberSavingsAccount(orgId, membership.id);
    const loanAccount = await this.accountService.findOwnedAccount(orgId, membership.id, 'member_loan');
    const [balance, loanBalance, attendanceRows, receiptRows] = await Promise.all([
      this.accountService.getBalance(orgId, account.id),
      loanAccount ? this.accountService.getBalance(orgId, loanAccount.id) : Promise.resolve(null),
      tx.attendance.findMany({ where: { orgId, membershipId: membership.id }, orderBy: { recordedAt: 'desc' }, take: 10 }),
      tx.receipt.findMany({ where: { orgId, issuedToMembershipId: membership.id }, orderBy: { issuedAt: 'desc' }, take: 10 }),
    ]);

    return {
      membership,
      savingsAccountId: account.id,
      savingsAccountNumber: account.accountNumber,
      loanAccountId: loanAccount?.id ?? null,
      loanAccountNumber: loanAccount?.accountNumber ?? null,
      balance: balance.toString(),
      loanBalance: loanBalance?.toString() ?? null,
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
        memberCode: generateMemberCode(),
        fullName: input.fullName,
        email: input.email ?? null,
        phone: input.phone ?? null,
        passwordHash,
        preferredLanguage: input.preferredLanguage ?? 'en',
        status: input.email || input.phone ? 'active' : 'unclaimed',
      },
    });

    // A brand-new user can never already hold a staff assignment elsewhere,
    // so no uniqueness check is needed here (unlike invite(), which targets
    // existing accounts).
    const membership = staff
      ? await this.organisationStaffRepository.create(tx, orgId, user.id, role.id)
      : await this.membershipRepository.create(tx, orgId, user.id, role.id);

    let savingsAccountNumber: string | undefined = undefined;
    if (!staff) {
      const savingsAccount = await this.accountService.ensureMemberSavingsAccount(orgId, membership.id);
      savingsAccountNumber = savingsAccount.accountNumber;
    }

    return {
      membership: {
        ...membership,
        accountNumber: savingsAccountNumber ?? membership.accountNumber,
      },
      temporaryPassword: input.initialPassword ? undefined : temporaryPassword,
    };
  }

  /**
   * Staff invites (org_admin/treasurer/secretary) still create the
   * OrganisationStaff row immediately — same as before. Member invites now
   * create a *pending* MembershipInvite instead: the invited person reviews
   * it (and the org's terms, if set) and accepts/declines from com-fin-app —
   * see acceptInvite()/declineInvite() below.
   */
  async invite(
    orgId: string,
    identifier: string,
    roleKey: string,
    invitedByUserId: string,
  ): Promise<MembershipSummaryRecord | MembershipInviteRecord> {
    const tx = this.tenantContext.getClient();
    const staff = isStaffRoleKey(roleKey);
    const role = await this.resolveRole(tx, roleKey);

    // identifier may be an email, phone, or the user's memberCode (their
    // shareable unique system ID) — matched case-insensitively on memberCode
    // since it's normally displayed/typed in uppercase but shouldn't be case-sensitive.
    const user = await tx.user.findFirst({
      where: { OR: [{ email: identifier }, { phone: identifier }, { memberCode: { equals: identifier, mode: 'insensitive' } }] },
    });
    if (!user) {
      throw new MemberIdentifierNotFoundError();
    }

    if (staff) {
      if (!user.email) {
        throw new StaffEmailRequiredError();
      }
      // An account can be staff at any number of different orgs at once (one
      // row each), so the only conflict worth blocking is a duplicate ACTIVE
      // row in THIS org — which the request's own org-scoped `tx` can already
      // see (RLS permits org_id = current_org_id). attachOrReactivate then
      // reuses a prior 'left' row for this (org, user) pair instead of
      // colliding with it.
      const existingHere = await this.organisationStaffRepository.findByOrgAndUser(tx, orgId, user.id);
      if (existingHere?.status === 'active') {
        throw new StaffAlreadyAssignedElsewhereError();
      }
      return this.organisationStaffRepository.attachOrReactivate(tx, orgId, user.id, role.id);
    }

    const existingMembership = await this.membershipRepository.findByOrgAndUser(tx, orgId, user.id);
    if (existingMembership && existingMembership.status === 'active') {
      throw new MembershipAlreadyExistsError();
    }
    const existingInvite = await tx.membershipInvite.findFirst({ where: { orgId, userId: user.id, status: 'pending' } });
    if (existingInvite) {
      throw new MembershipInviteAlreadyPendingError();
    }

    const organisation = await tx.organisation.findUniqueOrThrow({ where: { id: orgId } });
    const tokenHash = createHash('sha256').update(randomBytes(32)).digest('hex');
    const invite = await tx.membershipInvite.create({
      data: {
        orgId,
        roleId: role.id,
        userId: user.id,
        contactEmail: user.email,
        contactPhone: user.email ? null : user.phone,
        tokenHash,
        status: 'pending',
        invitedByUserId,
        expiresAt: new Date(Date.now() + INVITE_EXPIRY_MS),
        termsSnapshot: organisation.termsAndConditions,
      },
      include: MEMBERSHIP_INVITE_INCLUDE,
    });
    return toInviteRecord(invite);
  }

  /** Invites this org has sent (any status) — admin-facing visibility into the accept/decline flow. */
  async listInvites(orgId: string): Promise<MembershipInviteRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.membershipInvite.findMany({
      where: { orgId },
      include: MEMBERSHIP_INVITE_INCLUDE,
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(toInviteRecord);
  }

  /** Pending invites addressed to this user, across every org — the com-fin-app "pending approval" list. */
  async listPendingInvitesForUser(userId: string): Promise<MembershipInviteRecord[]> {
    const rows = await this.tenantContext.withUserScope(userId, (tx) =>
      tx.membershipInvite.findMany({
        where: { userId, status: 'pending' },
        include: MEMBERSHIP_INVITE_INCLUDE,
        orderBy: { createdAt: 'desc' },
      }),
    );
    const live = rows.filter((row) => row.expiresAt >= new Date());
    const expired = rows.filter((row) => row.expiresAt < new Date());
    if (expired.length > 0) {
      // Lazily settle stale invites the next time they'd otherwise be shown,
      // rather than running a separate expiry sweep job for this domain's scale.
      await this.tenantContext.withUserScope(userId, (tx) =>
        tx.membershipInvite.updateMany({ where: { id: { in: expired.map((row) => row.id) } }, data: { status: 'expired' } }),
      );
    }
    return live.map(toInviteRecord);
  }

  async acceptInvite(userId: string, inviteId: string, agreedToTerms: boolean): Promise<MembershipSummaryRecord> {
    const invite = await this.tenantContext.withUserScope(userId, (tx) =>
      tx.membershipInvite.findFirst({ where: { id: inviteId, userId, status: 'pending' } }),
    );
    if (!invite) {
      throw new MembershipInviteNotFoundError();
    }
    if (invite.expiresAt < new Date()) {
      await this.tenantContext.withUserScope(userId, (tx) =>
        tx.membershipInvite.update({ where: { id: inviteId }, data: { status: 'expired' } }),
      );
      throw new MembershipInviteExpiredError();
    }
    if (invite.termsSnapshot && !agreedToTerms) {
      throw new TermsNotAgreedError();
    }

    return this.tenantContext.withOrgScope(invite.orgId, async (tx) => {
      const existingMembership = await this.membershipRepository.findByOrgAndUser(tx, invite.orgId, userId);
      if (existingMembership && existingMembership.status === 'active') {
        throw new MembershipAlreadyExistsError();
      }
      const membership = existingMembership
        ? await this.membershipRepository.reactivateOrCreate(tx, invite.orgId, userId, invite.roleId)
        : await this.membershipRepository.create(tx, invite.orgId, userId, invite.roleId);

      await tx.membershipInvite.update({
        where: { id: inviteId },
        data: {
          status: 'accepted',
          acceptedAt: new Date(),
          agreedToTermsAt: invite.termsSnapshot ? new Date() : null,
          resultingMembershipId: membership.id,
        },
      });
      return membership;
    });
  }

  async declineInvite(userId: string, inviteId: string): Promise<void> {
    const invite = await this.tenantContext.withUserScope(userId, (tx) =>
      tx.membershipInvite.findFirst({ where: { id: inviteId, userId, status: 'pending' } }),
    );
    if (!invite) {
      throw new MembershipInviteNotFoundError();
    }
    await this.tenantContext.withOrgScope(invite.orgId, (tx) =>
      tx.membershipInvite.update({ where: { id: inviteId }, data: { status: 'declined' } }),
    );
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
        await this.membershipRepository.updateStatus(tx, id, 'left');
        return this.organisationStaffRepository.attachOrReactivate(tx, toOrgId, source.userId, role.id);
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
