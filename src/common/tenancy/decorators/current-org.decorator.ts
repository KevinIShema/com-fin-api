import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { TenantRequestContext } from '../../auth/jwt-payload.interface';

/** The resolved tenant context for the current request, set by OrgSelectedGuard. */
export const CurrentOrg = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): TenantRequestContext => {
    const request = ctx.switchToHttp().getRequest();
    return request.tenant;
  },
);
