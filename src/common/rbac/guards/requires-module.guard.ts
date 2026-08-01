import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { TenantRequestContext } from '../../auth/jwt-payload.interface';
import { TenantContextService } from '../../tenancy/tenant-context.service';
import { REQUIRES_MODULE_KEY } from '../decorators/requires-module.decorator';

/**
 * Checks `organisation_module.enabled` before any handler logic or RBAC check runs
 * (docs: module gating and RBAC are independent, layered checks — this answers
 * "does this organisation have this feature at all", CASL answers "can this user
 * perform this specific action"). Runs as a guard, ordered before
 * RequiresPermissionGuard. Because guards run before TenancyInterceptor opens the
 * request's main transaction, this does its own minimal self-contained RLS-scoped
 * read via TenantContextService.withOrgScope() rather than relying on
 * TenantContextService.getClient().
 */
@Injectable()
export class RequiresModuleGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenantContext: TenantContextService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const moduleKey = this.reflector.getAllAndOverride<string | undefined>(REQUIRES_MODULE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!moduleKey) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request & { tenant: TenantRequestContext }>();
    if (!request.tenant) {
      throw new ForbiddenException('No organisation context resolved for this request.');
    }

    const enabled = await this.tenantContext.withOrgScope(request.tenant.orgId, async (tx) => {
      const row = await tx.organisationModule.findUnique({
        where: { orgId_moduleKey: { orgId: request.tenant.orgId, moduleKey } },
        select: { enabled: true },
      });
      return row?.enabled ?? false;
    });

    if (!enabled) {
      throw new ForbiddenException(`Module "${moduleKey}" is not enabled for this organisation.`);
    }
    return true;
  }
}
