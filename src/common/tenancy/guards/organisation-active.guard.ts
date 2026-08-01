import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../auth/jwt-payload.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { SKIP_ORG_CONTEXT_KEY } from '../decorators/skip-org-context.decorator';

type TenantRequest = Request & { user: AuthenticatedUser; tenant?: TenantRequestContext };

/**
 * The enforcement point for "an organisation must be approved (status = active)
 * to use the admin/member-facing API at all." Runs immediately after
 * OrgSelectedGuard resolves `request.tenant`, before RequiresModuleGuard/
 * RequiresPermissionGuard or TenancyInterceptor open the request's main
 * transaction. `Organisation` carries no RLS (platform layer), so this reads it
 * via the plain app-role PrismaService — a single indexed lookup by primary key.
 *
 * Platform-role callers are exempt: platform staff must be able to operate on
 * pending/suspended organisations administratively (approving them, setting up
 * the founding admin, investigating a suspended org) — see OrganisationsModule
 * and MembershipsModule's platform-bypass paths, which route through here with
 * `request.tenant` unset in the first place (they use @SkipOrgContext()), so this
 * guard's own dual-check below is mostly a defence-in-depth backstop rather than
 * the primary gate for those routes.
 */
@Injectable()
export class OrganisationActiveGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const skipOrgContext = this.reflector.getAllAndOverride<boolean>(SKIP_ORG_CONTEXT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic || skipOrgContext) {
      return true;
    }

    const request = context.switchToHttp().getRequest<TenantRequest>();
    if (request.user?.platformRole) {
      return true;
    }
    if (!request.tenant) {
      // OrgSelectedGuard runs first in the pipeline and would already have
      // rejected this request if org context were required and missing.
      return true;
    }

    const org = await this.prisma.organisation.findUnique({
      where: { id: request.tenant.orgId },
      select: { status: true },
    });
    if (!org || org.status !== 'active') {
      throw new ForbiddenException(
        'This organisation is not currently active. Contact platform support if you believe this is a mistake.',
      );
    }
    return true;
  }
}
