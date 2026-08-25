import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../auth/jwt-payload.interface';
import { SKIP_ORG_CONTEXT_KEY } from '../decorators/skip-org-context.decorator';

export const ORG_HEADER = 'x-org-id';

/**
 * Resolves the active organisation for this request from the X-Org-Id header
 * against the JWT's `memberships` claim, and attaches `request.tenant`. Runs as a
 * guard (not an interceptor) so it can reject with 403 before TenancyInterceptor
 * ever opens a DB transaction for a request that has no business proceeding.
 *
 * Deliberately trusts the JWT's membership list rather than re-querying the DB on
 * every request (that would need its own RLS-scoped transaction before the "real"
 * one even opens) — bounded by the short access-token TTL. A membership
 * suspended/role-changed mid-session takes effect on next token refresh.
 */
@Injectable()
export class OrgSelectedGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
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

    const request = context.switchToHttp().getRequest<Request & { user: AuthenticatedUser; tenant?: TenantRequestContext }>();
    const orgId = request.header(ORG_HEADER);
    if (!orgId) {
      throw new ForbiddenException(`Missing required ${ORG_HEADER} header — select an organisation first.`);
    }

    // Two independent, orthogonal ways to be scoped to this org: a plain
    // Membership (multi-org, com-fin-member-app), or one of the account's
    // (possibly several) OrganisationStaff assignments (com-fin-admin). A user
    // could in principle match both for the SAME org (e.g. an org_admin who is
    // also personally a saving member of their own group) — membership is
    // checked first only because that was the original single-purpose path;
    // either match is equally valid, so this is not a priority ordering that
    // matters semantically, just which one happens to be resolved.
    const membership = request.user?.memberships?.find((m) => m.orgId === orgId);
    const staffOrg = request.user?.staffOrgs?.find((s) => s.orgId === orgId) ?? null;
    if (!membership && !staffOrg) {
      throw new ForbiddenException('You do not have an active membership or staff assignment in the selected organisation.');
    }

    request.tenant = membership
      ? { orgId: membership.orgId, membershipId: membership.membershipId, roleKey: membership.roleKey }
      : { orgId: staffOrg!.orgId, membershipId: staffOrg!.staffId, roleKey: staffOrg!.roleKey };
    return true;
  }
}
