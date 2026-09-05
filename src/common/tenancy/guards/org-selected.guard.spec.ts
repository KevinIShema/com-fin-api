import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { Reflector } from '@nestjs/core';
import { OrgSelectedGuard, ORG_HEADER } from './org-selected.guard';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import { SKIP_ORG_CONTEXT_KEY } from '../decorators/skip-org-context.decorator';
import { PREFER_MEMBERSHIP_CONTEXT_KEY } from '../decorators/prefer-membership-context.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../auth/jwt-payload.interface';

describe('OrgSelectedGuard', () => {
  let reflector: MockProxy<Reflector>;
  let guard: OrgSelectedGuard;

  const orgId = 'org-1';
  const user: AuthenticatedUser = {
    id: 'user-1',
    platformRole: null,
    memberships: [{ orgId, membershipId: 'mem-1', roleKey: 'member' }],
    staffOrgs: [{ orgId, staffId: 'staff-1', roleKey: 'org_admin' }],
  };

  function contextWith(request: Record<string, unknown>): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext;
  }

  function requestOf(overrides: Partial<{ user: AuthenticatedUser; header: (name: string) => string | undefined }> = {}) {
    const header = overrides.header ?? ((name: string) => (name === ORG_HEADER ? orgId : undefined));
    return { user: overrides.user ?? user, header, tenant: undefined as TenantRequestContext | undefined };
  }

  beforeEach(() => {
    reflector = mock<Reflector>();
    guard = new OrgSelectedGuard(reflector);
    reflector.getAllAndOverride.mockReturnValue(undefined);
  });

  it('allows public routes without resolving a tenant', () => {
    reflector.getAllAndOverride.mockImplementation((key) => (key === IS_PUBLIC_KEY ? true : undefined));
    expect(guard.canActivate(contextWith({}))).toBe(true);
  });

  it('allows routes marked @SkipOrgContext()', () => {
    reflector.getAllAndOverride.mockImplementation((key) => (key === SKIP_ORG_CONTEXT_KEY ? true : undefined));
    expect(guard.canActivate(contextWith({}))).toBe(true);
  });

  it('rejects when the org header is missing', () => {
    const request = requestOf({ header: () => undefined });
    expect(() => guard.canActivate(contextWith(request))).toThrow(ForbiddenException);
  });

  it('prefers the staff assignment when the caller is also a member', () => {
    const request = requestOf();
    expect(guard.canActivate(contextWith(request))).toBe(true);
    expect(request.tenant).toEqual({ orgId, membershipId: 'staff-1', roleKey: 'org_admin' });
  });

  it('uses the membership when @PreferMembershipContext() is set', () => {
    reflector.getAllAndOverride.mockImplementation((key) =>
      key === PREFER_MEMBERSHIP_CONTEXT_KEY ? true : undefined,
    );
    const request = requestOf();
    expect(guard.canActivate(contextWith(request))).toBe(true);
    expect(request.tenant).toEqual({ orgId, membershipId: 'mem-1', roleKey: 'member' });
  });

  it('falls back to membership when the caller is not staff', () => {
    const request = requestOf({
      user: { ...user, staffOrgs: [] },
    });
    expect(guard.canActivate(contextWith(request))).toBe(true);
    expect(request.tenant).toEqual({ orgId, membershipId: 'mem-1', roleKey: 'member' });
  });
});
