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
});
