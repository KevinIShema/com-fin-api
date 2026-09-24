import { Injectable } from '@nestjs/common';
import { UserRepository } from './repositories/user.repository';
import { MembershipLookupRepository } from './repositories/membership-lookup.repository';
import { PlatformMembershipLookupRepository } from './repositories/platform-membership-lookup.repository';
import { OrganisationStaffLookupRepository } from './repositories/organisation-staff-lookup.repository';
import { LoginHistoryRepository } from './repositories/login-history.repository';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import {
  AccountAlreadyClaimedError,
  AccountAlreadyExistsError,
  AccountNotActiveError,
  EmailOrPhoneAlreadyInUseError,
  EmailOrPhoneRequiredError,
  InvalidCredentialsError,
  MemberCodeNotFoundError,
  NoActiveMembershipError,
  StaffMustUseEmailError,
} from './domain/auth.errors';
import type { ActiveMembershipRecord, ActiveStaffRecord, AuthTokens, UserRecord } from './domain/auth.types';
import type { MembershipClaim, StaffClaim } from '../../common/auth/jwt-payload.interface';

export interface RegisterInput {
  email?: string;
  phone?: string;
  password: string;
  fullName: string;
  preferredLanguage?: 'en' | 'rw';
}

export interface LoginInput {
  identifier: string;
  password: string;
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthResult {
  tokens: AuthTokens;
  user: UserRecord;
  memberships: ActiveMembershipRecord[];
  staffOrgs: ActiveStaffRecord[];
  platformRole: string | null;
  expiresIn: number;
  activeOrgId: string | null;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly userRepository: UserRepository,
    private readonly membershipLookupRepository: MembershipLookupRepository,
    private readonly organisationStaffLookupRepository: OrganisationStaffLookupRepository,
    private readonly platformMembershipLookupRepository: PlatformMembershipLookupRepository,
    private readonly passwordService: PasswordService,
    private readonly tokenService: TokenService,
    private readonly loginHistoryRepository: LoginHistoryRepository,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    if (!input.email && !input.phone) {
      throw new EmailOrPhoneRequiredError();
    }
    if (input.email && (await this.userRepository.findByEmailOrPhone(input.email))) {
      throw new AccountAlreadyExistsError();
    }
    if (input.phone && (await this.userRepository.findByEmailOrPhone(input.phone))) {
      throw new AccountAlreadyExistsError();
    }

    const passwordHash = await this.passwordService.hash(input.password);
    const user = await this.userRepository.create({
      email: input.email,
      phone: input.phone,
      passwordHash,
      fullName: input.fullName,
      preferredLanguage: input.preferredLanguage,
    });

    // A brand-new user has no memberships/staff assignments yet — tokens are
    // still issued so they can immediately proceed to accept an invite. A
    // self-registered user can never already hold a platform-staff role, and
    // has no organisation to be "active" yet.
    return this.issueTokens(user, [], [], null, null);
  }

  async claimAccount(input: {
    memberCode: string;
    email?: string;
    phone?: string;
    password: string;
  }): Promise<AuthResult> {
    const user = await this.userRepository.findByMemberCode(input.memberCode.trim().toUpperCase());
    if (!user) {
      throw new MemberCodeNotFoundError();
    }
    // Only unclaimed accounts or accounts missing credentials can be claimed
    if (user.status !== 'unclaimed' && user.email && user.phone) {
      throw new AccountAlreadyClaimedError();
    }
    if (input.email) {
      const existing = await this.userRepository.findByEmailOrPhone(input.email);
      if (existing && existing.id !== user.id) {
        throw new EmailOrPhoneAlreadyInUseError();
      }
    }
    if (input.phone) {
      const existing = await this.userRepository.findByEmailOrPhone(input.phone);
      if (existing && existing.id !== user.id) {
        throw new EmailOrPhoneAlreadyInUseError();
      }
    }
    const passwordHash = await this.passwordService.hash(input.password);
    const updatedUser = await this.userRepository.activateClaimedAccount(user.id, {
      email: input.email,
      phone: input.phone,
      passwordHash,
    });

    const [memberships, staffOrgs, platformRole] = await Promise.all([
      this.membershipLookupRepository.findActiveMembershipsForUser(user.id),
      this.organisationStaffLookupRepository.findForUser(user.id),
      this.platformMembershipLookupRepository.findActiveRoleKeyForUser(user.id),
    ]);
    const defaultOrgId = memberships[0]?.orgId ?? staffOrgs[0]?.orgId ?? null;
    return this.issueTokens(updatedUser, memberships, staffOrgs, platformRole, defaultOrgId);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const user = await this.userRepository.findByEmailOrPhone(input.identifier);
    if (!user) {
      // No matching account to record a login_history row against (FK to user) —
      // an identifier-enumeration attempt, not an attempt against a real account.
      throw new InvalidCredentialsError();
    }
    const validPassword = await this.passwordService.verify(user.passwordHash, input.password);
    if (!validPassword) {
      await this.loginHistoryRepository.record(user.id, 'failed_credentials', input.ipAddress, input.userAgent);
      throw new InvalidCredentialsError();
    }
    if (user.status !== 'active') {
      throw new AccountNotActiveError(user.status);
    }

    const memberships = await this.membershipLookupRepository.findActiveMembershipsForUser(user.id);
    const staffOrgs = await this.organisationStaffLookupRepository.findForUser(user.id);
    const platformRole = await this.platformMembershipLookupRepository.findActiveRoleKeyForUser(user.id);

    // Policy: platform staff and organisation staff (org_admin/treasurer/
    // secretary) must sign in with email — phone login is reserved for plain
    // members on com-fin-member-app. `identifier` matched by findByEmailOrPhone
    // above via EITHER email or phone; if it matched phone (not this user's
    // email) and this account turns out to be staff anywhere, reject rather
    // than silently logging them in — even though the password was correct,
    // this is not a credentials failure, so it is not recorded as one.
    const usedPhone = input.identifier !== user.email;
    if (usedPhone && (staffOrgs.length > 0 || platformRole)) {
      throw new StaffMustUseEmailError();
    }

    await this.loginHistoryRepository.record(user.id, 'success', input.ipAddress, input.userAgent);
    // Never auto-select an org on login, even with exactly one membership/staff
    // org — the client always goes through an explicit select-organisation step.
    return this.issueTokens(user, memberships, staffOrgs, platformRole, null);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    const payload = this.tokenService.verifyRefreshToken(refreshToken);
    const user = await this.userRepository.findById(payload.sub);
    if (!user || user.status !== 'active') {
      throw new InvalidCredentialsError();
    }
    // Re-fetched fresh from DB (not from the old token) so a role change or
    // suspension since the last login takes effect on refresh.
    const memberships = await this.membershipLookupRepository.findActiveMembershipsForUser(user.id);
    const staffOrgs = await this.organisationStaffLookupRepository.findForUser(user.id);
    const platformRole = await this.platformMembershipLookupRepository.findActiveRoleKeyForUser(user.id);
    // The refresh token carries the org selected at select/switch-organisation
    // time (if any) — carry it forward only while that org is still reachable
    // (a member org still in `memberships`, or still one of the user's
    // `staffOrgs`), so a since-removed relationship silently drops back to "no org".
    const stillReachable =
      payload.orgId && (memberships.some((m) => m.orgId === payload.orgId) || staffOrgs.some((s) => s.orgId === payload.orgId));
    const activeOrgId = stillReachable ? (payload.orgId as string) : null;
    return this.issueTokens(user, memberships, staffOrgs, platformRole, activeOrgId);
  }

  /** Verifies the user has SOME relationship to org_id — a member row or one of their staff assignments — before confirming selection. */
  async selectOrganisation(userId: string, orgId: string): Promise<AuthResult> {
    const [membership, staffOrgs] = await Promise.all([
      this.membershipLookupRepository.findActiveMembership(userId, orgId),
      this.organisationStaffLookupRepository.findForUser(userId),
    ]);
    if (!membership && !staffOrgs.some((s) => s.orgId === orgId)) {
      throw new NoActiveMembershipError();
    }
    const user = await this.userRepository.findById(userId);
    if (!user || user.status !== 'active') {
      throw new InvalidCredentialsError();
    }
    const memberships = await this.membershipLookupRepository.findActiveMembershipsForUser(userId);
    const platformRole = await this.platformMembershipLookupRepository.findActiveRoleKeyForUser(userId);
    return this.issueTokens(user, memberships, staffOrgs, platformRole, orgId);
  }

  /** Self-service only — the caller can only ever change their own language, never anyone else's. */
  async updateOwnLanguage(userId: string, preferredLanguage: 'en' | 'rw'): Promise<void> {
    await this.userRepository.updatePreferredLanguage(userId, preferredLanguage);
  }

  /** Self-service profile edit — fullName/email/phone. Email/phone must stay
   * unique account-wide, same constraint registration already enforces. */
  async updateProfile(
    userId: string,
    input: { fullName?: string; email?: string; phone?: string },
  ): Promise<UserRecord> {
    if (input.email) {
      const existing = await this.userRepository.findByEmailOrPhone(input.email);
      if (existing && existing.id !== userId) throw new EmailOrPhoneAlreadyInUseError();
    }
    if (input.phone) {
      const existing = await this.userRepository.findByEmailOrPhone(input.phone);
      if (existing && existing.id !== userId) throw new EmailOrPhoneAlreadyInUseError();
    }
    return this.userRepository.updateProfile(userId, input);
  }

  /** Self-service password change for logged-in users. Verifies current password first. */
  async changePassword(userId: string, currentPlain: string, newPlain: string): Promise<void> {
    const user = await this.userRepository.findById(userId);
    if (!user) {
      throw new InvalidCredentialsError();
    }
    const valid = await this.passwordService.verify(user.passwordHash, currentPlain);
    if (!valid) {
      throw new InvalidCredentialsError();
    }
    const newHash = await this.passwordService.hash(newPlain);
    await this.userRepository.updatePasswordHash(userId, newHash);
  }

  private issueTokens(
    user: UserRecord,
    memberships: ActiveMembershipRecord[],
    staffOrgs: ActiveStaffRecord[],
    platformRole: string | null,
    activeOrgId: string | null,
  ): AuthResult {
    const membershipClaims: MembershipClaim[] = memberships.map((m) => ({
      orgId: m.orgId,
      membershipId: m.membershipId,
      roleKey: m.roleKey,
    }));
    const staffClaims: StaffClaim[] = staffOrgs.map((s) => ({ orgId: s.orgId, staffId: s.staffId, roleKey: s.roleKey }));
    const accessToken = this.tokenService.signAccessToken(user.id, membershipClaims, staffClaims, platformRole);
    const refreshToken = this.tokenService.signRefreshToken(user.id, activeOrgId ?? undefined);
    return {
      tokens: { accessToken, refreshToken },
      user,
      memberships,
      staffOrgs,
      platformRole,
      activeOrgId,
      expiresIn: this.tokenService.accessTokenExpiresIn(accessToken),
    };
  }
}
