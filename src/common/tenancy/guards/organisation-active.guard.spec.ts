import type { ExecutionContext } from '@nestjs/common';
import { ForbiddenException } from '@nestjs/common';
import { mock, MockProxy } from 'jest-mock-extended';
import { Reflector } from '@nestjs/core';
import { OrganisationActiveGuard } from './organisation-active.guard';
import type { PrismaService } from '../../prisma/prisma.service';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import { SKIP_ORG_CONTEXT_KEY } from '../decorators/skip-org-context.decorator';

describe('OrganisationActiveGuard', () => {
  let reflector: MockProxy<Reflector>;
  let findUnique: jest.Mock;
  let prisma: PrismaService;
  let guard: OrganisationActiveGuard;

  function contextWith(request: Record<string, unknown>): ExecutionContext {
    return {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => undefined,
      getClass: () => undefined,
    } as unknown as ExecutionContext;
  }

  beforeEach(() => {
    reflector = mock<Reflector>();
    findUnique = jest.fn();
    prisma = { organisation: { findUnique } } as unknown as PrismaService;
    guard = new OrganisationActiveGuard(reflector, prisma);
    reflector.getAllAndOverride.mockReturnValue(undefined);
  });

  it('allows public routes without touching the database', async () => {
    reflector.getAllAndOverride.mockImplementation((key) => (key === IS_PUBLIC_KEY ? true : undefined));

    await expect(guard.canActivate(contextWith({}))).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('allows routes marked @SkipOrgContext() without touching the database', async () => {
    reflector.getAllAndOverride.mockImplementation((key) => (key === SKIP_ORG_CONTEXT_KEY ? true : undefined));

    await expect(guard.canActivate(contextWith({}))).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('allows a platform-role caller regardless of organisation status', async () => {
    const request = { user: { platformRole: 'platform_admin' }, tenant: { orgId: 'org-1' } };

    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);
    expect(findUnique).not.toHaveBeenCalled();
  });

  it('allows a request with no resolved tenant (OrgSelectedGuard already gates this)', async () => {
    const request = { user: { platformRole: null } };

    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);
  });

  it('allows an org-scoped caller when the organisation is active', async () => {
    const request = { user: { platformRole: null }, tenant: { orgId: 'org-1' } };
    findUnique.mockResolvedValue({ status: 'active' });

    await expect(guard.canActivate(contextWith(request))).resolves.toBe(true);
  });

  it.each(['pending', 'suspended', 'archived'])(
    'blocks an org-scoped caller when the organisation is %s',
    async (status) => {
      const request = { user: { platformRole: null }, tenant: { orgId: 'org-1' } };
      findUnique.mockResolvedValue({ status });

      await expect(guard.canActivate(contextWith(request))).rejects.toThrow(ForbiddenException);
    },
  );

  it('blocks when the organisation cannot be found', async () => {
    const request = { user: { platformRole: null }, tenant: { orgId: 'missing-org' } };
    findUnique.mockResolvedValue(null);

    await expect(guard.canActivate(contextWith(request))).rejects.toThrow(ForbiddenException);
  });
});
