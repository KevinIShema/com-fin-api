import { SetMetadata } from '@nestjs/common';

export const REQUIRES_PLATFORM_ROLE_KEY = 'requiresPlatformRole';

/**
 * Declares that a route is platform-portal-only, restricted to one or more
 * platform-scope role keys (only platform_admin exists in the MVP — see seed.ts).
 * Enforced by RequiresPlatformRoleGuard. Combine with @SkipOrgContext() — platform
 * staff act across every tenant, not within a selected organisation.
 */
export const RequiresPlatformRole = (...roleKeys: string[]): MethodDecorator & ClassDecorator =>
  SetMetadata(REQUIRES_PLATFORM_ROLE_KEY, roleKeys);
