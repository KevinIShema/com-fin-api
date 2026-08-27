import { mock, MockProxy } from 'jest-mock-extended';
import { AuthService } from './auth.service';
import { UserRepository } from './repositories/user.repository';
import { MembershipLookupRepository } from './repositories/membership-lookup.repository';
import { OrganisationStaffLookupRepository } from './repositories/organisation-staff-lookup.repository';
import { PlatformMembershipLookupRepository } from './repositories/platform-membership-lookup.repository';
import { PasswordService } from './password.service';
import { TokenService } from './token.service';
import { LoginHistoryRepository } from './repositories/login-history.repository';
import {
  AccountAlreadyExistsError,
  AccountNotActiveError,
  EmailOrPhoneAlreadyInUseError,
  InvalidCredentialsError,
  NoActiveMembershipError,
  StaffMustUseEmailError,
} from './domain/auth.errors';
import type { ActiveMembershipRecord, ActiveStaffRecord, UserRecord } from './domain/auth.types';

describe('AuthService', () => {
  let userRepository: MockProxy<UserRepository>;
  let membershipLookupRepository: MockProxy<MembershipLookupRepository>;
  let organisationStaffLookupRepository: MockProxy<OrganisationStaffLookupRepository>;
  let platformMembershipLookupRepository: MockProxy<PlatformMembershipLookupRepository>;
  let passwordService: MockProxy<PasswordService>;
  let tokenService: MockProxy<TokenService>;
  let loginHistoryRepository: MockProxy<LoginHistoryRepository>;
  let service: AuthService;

  const activeUser: UserRecord = {
    id: 'user-1',
    memberCode: 'CF-JANE01',
    email: 'jane@example.com',
    phone: null,
    passwordHash: 'hashed',
    fullName: 'Jane Uwimana',
    preferredLanguage: 'rw',
    status: 'active',
    createdAt: new Date('2026-01-01'),
    updatedAt: new Date('2026-01-01'),
  };

  const membership: ActiveMembershipRecord = {
    membershipId: 'membership-1',
    orgId: 'org-1',
    orgName: 'Test Ibimina',
    roleKey: 'member',
  };

  const staffOrg: ActiveStaffRecord = {
    staffId: 'staff-1',
    orgId: 'org-2',
    orgName: 'Kigali Savers',
    roleKey: 'treasurer',
  };

  beforeEach(() => {
    userRepository = mock<UserRepository>();
    membershipLookupRepository = mock<MembershipLookupRepository>();
    organisationStaffLookupRepository = mock<OrganisationStaffLookupRepository>();
    platformMembershipLookupRepository = mock<PlatformMembershipLookupRepository>();
    passwordService = mock<PasswordService>();
    tokenService = mock<TokenService>();
    loginHistoryRepository = mock<LoginHistoryRepository>();
    service = new AuthService(
      userRepository,
      membershipLookupRepository,
      organisationStaffLookupRepository,
      platformMembershipLookupRepository,
      passwordService,
      tokenService,
      loginHistoryRepository,
    );

    organisationStaffLookupRepository.findForUser.mockResolvedValue([]);
    platformMembershipLookupRepository.findActiveRoleKeyForUser.mockResolvedValue(null);
    tokenService.signAccessToken.mockReturnValue('access-token');
    tokenService.signRefreshToken.mockReturnValue('refresh-token');
    tokenService.accessTokenExpiresIn.mockReturnValue(900);
  });

  describe('register', () => {
    it('creates a user and issues tokens with no memberships/staff assignment yet', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(null);
      passwordService.hash.mockResolvedValue('hashed');
      userRepository.create.mockResolvedValue(activeUser);

      const result = await service.register({
        email: 'jane@example.com',
        password: 'password123',
        fullName: 'Jane Uwimana',
      });

      expect(result.user).toBe(activeUser);
      expect(result.memberships).toEqual([]);
      expect(result.staffOrgs).toEqual([]);
      expect(result.tokens).toEqual({ accessToken: 'access-token', refreshToken: 'refresh-token' });
      expect(result.activeOrgId).toBeNull();
      expect(result.expiresIn).toBe(900);
      expect(tokenService.signAccessToken).toHaveBeenCalledWith('user-1', [], [], null);
      expect(tokenService.signRefreshToken).toHaveBeenCalledWith('user-1', undefined);
    });

    it('rejects registration when the email is already taken', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(activeUser);

      await expect(
        service.register({ email: 'jane@example.com', password: 'password123', fullName: 'Jane' }),
      ).rejects.toThrow(AccountAlreadyExistsError);
      expect(userRepository.create).not.toHaveBeenCalled();
    });
  });

  describe('updateProfile', () => {
    it('updates fullName without touching email/phone uniqueness checks', async () => {
      userRepository.updateProfile.mockResolvedValue({ ...activeUser, fullName: 'Jane Mukamana' });

      const result = await service.updateProfile('user-1', { fullName: 'Jane Mukamana' });

      expect(userRepository.findByEmailOrPhone).not.toHaveBeenCalled();
      expect(userRepository.updateProfile).toHaveBeenCalledWith('user-1', { fullName: 'Jane Mukamana' });
      expect(result.fullName).toBe('Jane Mukamana');
    });

    it('allows keeping your own email unchanged', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(activeUser);
      userRepository.updateProfile.mockResolvedValue(activeUser);

      await service.updateProfile('user-1', { email: 'jane@example.com' });

      expect(userRepository.updateProfile).toHaveBeenCalledWith('user-1', { email: 'jane@example.com' });
    });

    it('rejects an email already taken by a different account', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue({ ...activeUser, id: 'user-2' });

      await expect(service.updateProfile('user-1', { email: 'taken@example.com' })).rejects.toThrow(
        EmailOrPhoneAlreadyInUseError,
      );
      expect(userRepository.updateProfile).not.toHaveBeenCalled();
    });

    it('rejects a phone already taken by a different account', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue({ ...activeUser, id: 'user-2' });

      await expect(service.updateProfile('user-1', { phone: '+250788111222' })).rejects.toThrow(
        EmailOrPhoneAlreadyInUseError,
      );
      expect(userRepository.updateProfile).not.toHaveBeenCalled();
    });
  });

  describe('login', () => {
    it('issues tokens embedding the memberships claim on success', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(activeUser);
      passwordService.verify.mockResolvedValue(true);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([membership]);

      const result = await service.login({ identifier: 'jane@example.com', password: 'password123' });

      expect(result.memberships).toEqual([membership]);
      expect(result.activeOrgId).toBeNull();
      expect(tokenService.signAccessToken).toHaveBeenCalledWith(
        'user-1',
        [{ orgId: 'org-1', membershipId: 'membership-1', roleKey: 'member' }],
        [],
        null,
      );
    });

    it('embeds the staff claim on success, independent of memberships', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(activeUser);
      passwordService.verify.mockResolvedValue(true);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([membership]);
      organisationStaffLookupRepository.findForUser.mockResolvedValue([staffOrg]);

      const result = await service.login({ identifier: 'jane@example.com', password: 'password123' });

      expect(result.staffOrgs).toEqual([staffOrg]);
      expect(result.memberships).toEqual([membership]);
      expect(tokenService.signAccessToken).toHaveBeenCalledWith(
        'user-1',
        [{ orgId: 'org-1', membershipId: 'membership-1', roleKey: 'member' }],
        [{ orgId: 'org-2', staffId: 'staff-1', roleKey: 'treasurer' }],
        null,
      );
    });

    it('embeds multiple staff claims when the account is staff of several orgs at once', async () => {
      const staffOrg2: ActiveStaffRecord = { staffId: 'staff-2', orgId: 'org-3', orgName: 'Huye Savers', roleKey: 'org_admin' };
      userRepository.findByEmailOrPhone.mockResolvedValue(activeUser);
      passwordService.verify.mockResolvedValue(true);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([]);
      organisationStaffLookupRepository.findForUser.mockResolvedValue([staffOrg, staffOrg2]);

      const result = await service.login({ identifier: 'jane@example.com', password: 'password123' });

      expect(result.staffOrgs).toEqual([staffOrg, staffOrg2]);
      expect(tokenService.signAccessToken).toHaveBeenCalledWith(
        'user-1',
        [],
        [
          { orgId: 'org-2', staffId: 'staff-1', roleKey: 'treasurer' },
          { orgId: 'org-3', staffId: 'staff-2', roleKey: 'org_admin' },
        ],
        null,
      );
    });

    it('embeds the platform role claim when the user is also platform staff', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(activeUser);
      passwordService.verify.mockResolvedValue(true);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([]);
      platformMembershipLookupRepository.findActiveRoleKeyForUser.mockResolvedValue('platform_admin');

      const result = await service.login({ identifier: 'jane@example.com', password: 'password123' });

      expect(result.platformRole).toBe('platform_admin');
      expect(tokenService.signAccessToken).toHaveBeenCalledWith('user-1', [], [], 'platform_admin');
    });

    it('rejects an unknown identifier', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(null);

      await expect(service.login({ identifier: 'nope@example.com', password: 'x' })).rejects.toThrow(
        InvalidCredentialsError,
      );
    });

    it('rejects a wrong password', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue(activeUser);
      passwordService.verify.mockResolvedValue(false);

      await expect(service.login({ identifier: 'jane@example.com', password: 'wrong' })).rejects.toThrow(
        InvalidCredentialsError,
      );
    });

    it('rejects login for a suspended account', async () => {
      userRepository.findByEmailOrPhone.mockResolvedValue({ ...activeUser, status: 'suspended' });
      passwordService.verify.mockResolvedValue(true);

      await expect(service.login({ identifier: 'jane@example.com', password: 'password123' })).rejects.toThrow(
        AccountNotActiveError,
      );
    });

    it('rejects a staff account (org staff) logging in via phone instead of email', async () => {
      const staffUser = { ...activeUser, phone: '+250788000000' };
      userRepository.findByEmailOrPhone.mockResolvedValue(staffUser);
      passwordService.verify.mockResolvedValue(true);
      organisationStaffLookupRepository.findForUser.mockResolvedValue([staffOrg]);

      await expect(
        service.login({ identifier: '+250788000000', password: 'password123' }),
      ).rejects.toThrow(StaffMustUseEmailError);
      // Not a credentials failure, so no login_history row is recorded either way.
      expect(loginHistoryRepository.record).not.toHaveBeenCalled();
    });

    it('rejects a platform-staff account logging in via phone instead of email', async () => {
      const staffUser = { ...activeUser, phone: '+250788000000' };
      userRepository.findByEmailOrPhone.mockResolvedValue(staffUser);
      passwordService.verify.mockResolvedValue(true);
      platformMembershipLookupRepository.findActiveRoleKeyForUser.mockResolvedValue('platform_admin');

      await expect(
        service.login({ identifier: '+250788000000', password: 'password123' }),
      ).rejects.toThrow(StaffMustUseEmailError);
    });

    it('allows a plain member (no staff/platform role) to log in via phone', async () => {
      const memberUser = { ...activeUser, phone: '+250788000000' };
      userRepository.findByEmailOrPhone.mockResolvedValue(memberUser);
      passwordService.verify.mockResolvedValue(true);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([membership]);

      const result = await service.login({ identifier: '+250788000000', password: 'password123' });

      expect(result.memberships).toEqual([membership]);
    });
  });

  describe('refresh', () => {
    it('re-fetches memberships fresh from the DB rather than trusting the old token', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({ sub: 'user-1', type: 'refresh', jti: 'jti-1' });
      userRepository.findById.mockResolvedValue(activeUser);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([membership]);

      const result = await service.refresh('some-refresh-token');

      expect(result.memberships).toEqual([membership]);
      expect(membershipLookupRepository.findActiveMembershipsForUser).toHaveBeenCalledWith('user-1');
    });

    it('carries the active org forward while its membership is still active', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({
        sub: 'user-1',
        type: 'refresh',
        jti: 'jti-1',
        orgId: 'org-1',
      });
      userRepository.findById.mockResolvedValue(activeUser);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([membership]);

      const result = await service.refresh('some-refresh-token');

      expect(result.activeOrgId).toBe('org-1');
      expect(tokenService.signRefreshToken).toHaveBeenCalledWith('user-1', 'org-1');
    });

    it('carries the active org forward while it is still the user\'s staff org', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({
        sub: 'user-1',
        type: 'refresh',
        jti: 'jti-1',
        orgId: 'org-2',
      });
      userRepository.findById.mockResolvedValue(activeUser);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([]);
      organisationStaffLookupRepository.findForUser.mockResolvedValue([staffOrg]);

      const result = await service.refresh('some-refresh-token');

      expect(result.activeOrgId).toBe('org-2');
    });

    it('drops the active org once neither membership nor staff assignment covers it', async () => {
      tokenService.verifyRefreshToken.mockReturnValue({
        sub: 'user-1',
        type: 'refresh',
        jti: 'jti-1',
        orgId: 'org-gone',
      });
      userRepository.findById.mockResolvedValue(activeUser);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([membership]);

      const result = await service.refresh('some-refresh-token');

      expect(result.activeOrgId).toBeNull();
    });
  });

  describe('selectOrganisation', () => {
    it('reissues tokens scoped to the selected org when the membership is active', async () => {
      membershipLookupRepository.findActiveMembership.mockResolvedValue(membership);
      userRepository.findById.mockResolvedValue(activeUser);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([membership]);

      const result = await service.selectOrganisation('user-1', 'org-1');

      expect(result.activeOrgId).toBe('org-1');
      expect(result.tokens).toEqual({ accessToken: 'access-token', refreshToken: 'refresh-token' });
      expect(tokenService.signRefreshToken).toHaveBeenCalledWith('user-1', 'org-1');
    });

    it('reissues tokens scoped to the selected org when it matches the staff assignment', async () => {
      membershipLookupRepository.findActiveMembership.mockResolvedValue(null);
      organisationStaffLookupRepository.findForUser.mockResolvedValue([staffOrg]);
      userRepository.findById.mockResolvedValue(activeUser);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([]);

      const result = await service.selectOrganisation('user-1', 'org-2');

      expect(result.activeOrgId).toBe('org-2');
    });

    it('selects whichever of several staff orgs matches, leaving the rest embedded in the token', async () => {
      const staffOrg2: ActiveStaffRecord = { staffId: 'staff-2', orgId: 'org-3', orgName: 'Huye Savers', roleKey: 'org_admin' };
      membershipLookupRepository.findActiveMembership.mockResolvedValue(null);
      organisationStaffLookupRepository.findForUser.mockResolvedValue([staffOrg, staffOrg2]);
      userRepository.findById.mockResolvedValue(activeUser);
      membershipLookupRepository.findActiveMembershipsForUser.mockResolvedValue([]);

      const result = await service.selectOrganisation('user-1', 'org-3');

      expect(result.activeOrgId).toBe('org-3');
      expect(result.staffOrgs).toEqual([staffOrg, staffOrg2]);
    });

    it('throws when neither an active membership nor a matching staff assignment exists for that org', async () => {
      membershipLookupRepository.findActiveMembership.mockResolvedValue(null);
      organisationStaffLookupRepository.findForUser.mockResolvedValue([]);

      await expect(service.selectOrganisation('user-1', 'org-2')).rejects.toThrow(NoActiveMembershipError);
    });
  });
});
