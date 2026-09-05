import { mock, MockProxy } from 'jest-mock-extended';
import { CaslAbilityFactory } from './casl-ability.factory';
import { PermissionRepository } from './permission.repository';

describe('CaslAbilityFactory — member-owns-own-claim/application structural rules', () => {
  let permissionRepository: MockProxy<PermissionRepository>;
  let factory: CaslAbilityFactory;

  beforeEach(() => {
    permissionRepository = mock<PermissionRepository>();
    factory = new CaslAbilityFactory(permissionRepository);
  });

  it('grants a member read/create on PaymentClaim and LoanApplication', async () => {
    permissionRepository.findPermissionKeysForRoleKey.mockResolvedValue(new Set(['payment_claim:create', 'payment_claim:read', 'loan_application:create', 'loan_application:read']));

    const ability = await factory.createForMembership({ orgId: 'org-1', userId: 'user-1', membershipId: 'membership-1', roleKey: 'member' });

    expect(ability.can('read', 'PaymentClaim')).toBe(true);
    expect(ability.can('create', 'PaymentClaim')).toBe(true);
    expect(ability.can('read', 'LoanApplication')).toBe(true);
    expect(ability.can('create', 'LoanApplication')).toBe(true);
    // NOTE: the `membershipId` condition attached to this grant (see
    // casl-ability.factory.ts) is NOT instance-enforced here — CASL only
    // evaluates conditions against a real tagged subject instance, and
    // RequiresPermissionGuard only ever calls `ability.can(action, subjectType)`
    // with a bare type string (see assert-org-match.ts's doc comment). The
    // actual own-claim/own-application restriction is enforced in
    // PendingContributionsService/LoanApplicationsService (see their specs).
  });

  it('does not grant a treasurer create on LoanApplication (no officer-submitted loan path)', async () => {
    permissionRepository.findPermissionKeysForRoleKey.mockResolvedValue(new Set(['loan_application:read', 'loan_application:update']));

    const ability = await factory.createForMembership({ orgId: 'org-1', userId: 'user-2', membershipId: 'staff-1', roleKey: 'treasurer' });

    expect(ability.can('read', 'LoanApplication')).toBe(true);
    expect(ability.can('update', 'LoanApplication')).toBe(true);
    expect(ability.can('create', 'LoanApplication')).toBe(false);
  });

  it('grants staff Enquiry and MemberMessage even when role_permission is stale', async () => {
    permissionRepository.findPermissionKeysForRoleKey.mockResolvedValue(new Set());

    const ability = await factory.createForMembership({ orgId: 'org-1', userId: 'user-3', membershipId: 'staff-2', roleKey: 'org_admin' });

    expect(ability.can('create', 'Enquiry')).toBe(true);
    expect(ability.can('read', 'Enquiry')).toBe(true);
    expect(ability.can('read', 'MemberMessage')).toBe(true);
    expect(ability.can('update', 'MemberMessage')).toBe(true);
  });

  it('does not grant a plain member Enquiry', async () => {
    permissionRepository.findPermissionKeysForRoleKey.mockResolvedValue(new Set(['member_message:create', 'member_message:read']));

    const ability = await factory.createForMembership({ orgId: 'org-1', userId: 'user-4', membershipId: 'membership-2', roleKey: 'member' });

    expect(ability.can('create', 'Enquiry')).toBe(false);
    expect(ability.can('read', 'Enquiry')).toBe(false);
  });

  it('unions a staff extra role so a dual-role member can still open a support enquiry', async () => {
    permissionRepository.findPermissionKeysForRoleKey.mockImplementation(async (roleKey: string) => {
      if (roleKey === 'member') return new Set(['member_message:create', 'member_message:read']);
      return new Set();
    });

    const ability = await factory.createForMembership({
      orgId: 'org-1',
      userId: 'user-5',
      membershipId: 'membership-3',
      roleKey: 'member',
      extraRoleKeys: ['org_admin'],
    });

    expect(ability.can('create', 'Enquiry')).toBe(true);
    expect(ability.can('read', 'MemberMessage')).toBe(true);
  });
});
