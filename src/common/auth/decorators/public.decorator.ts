import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * Marks a route as not requiring authentication or tenancy context — bypasses
 * JwtAuthGuard, OrgSelectedGuard, and TenancyInterceptor's transaction wrapping.
 * Used only for routes that operate on platform-scoped data (register/login) or
 * infrastructure endpoints (health checks).
 */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);
