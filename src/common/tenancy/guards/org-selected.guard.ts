import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { IS_PUBLIC_KEY } from '../../auth/decorators/public.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../auth/jwt-payload.interface';
import { SKIP_ORG_CONTEXT_KEY } from '../decorators/skip-org-context.decorator';
import { PREFER_MEMBERSHIP_CONTEXT_KEY } from '../decorators/prefer-membership-context.decorator';

export const ORG_HEADER = 'x-org-id';

/**
 * Resolves the active organisation for this request from the X-Org-Id header
 * against the JWT's `memberships` / `staffOrgs` claims, and attaches
 * `request.tenant`. Runs as a guard (not an interceptor) so it can reject with
 * 403 before TenancyInterceptor ever opens a DB transaction for a request that
 * has no business proceeding.
 *
 * Deliberately trusts the JWT's membership list rather than re-querying the DB
 * on every request (that would need its own RLS-scoped transaction before the
 * "real" one even opens) — bounded by the short access-token TTL. A membership
 * suspended/role-changed mid-session takes effect on next token refresh.
 *
 * When the same account is both a plain member AND staff of this org, default
 * is the staff assignment (admin-portal officers need officer grants — Support
 * enquiries, org-wide member messages, loan review). Member-portal routes opt
 * into membership via @PreferMembershipContext() so `roleKey` stays `'member'`.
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
    const preferMembership = this.reflector.getAllAndOverride<boolean>(PREFER_MEMBERSHIP_CONTEXT_KEY, [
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

    // Two independent ways to be scoped to this org: a plain Membership
    // (com-fin-member-app) or an OrganisationStaff assignment (com-fin-admin).
    // The same account can hold both in the SAME org (an officer who also
    // saves). Default to staff so admin-portal officer grants apply;
    // @PreferMembershipContext() flips that for member-portal routes.
    const membership = request.user?.memberships?.find((m) => m.orgId === orgId);
    const staffOrg = request.user?.staffOrgs?.find((s) => s.orgId === orgId) ?? null;
    if (!membership && !staffOrg) {
      throw new ForbiddenException('You do not have an active membership or staff assignment in the selected organisation.');
    }

    const useMembership = Boolean(membership) && (preferMembership || !staffOrg);
    request.tenant = useMembership
      ? { orgId: membership!.orgId, membershipId: membership!.membershipId, roleKey: membership!.roleKey }
      : { orgId: staffOrg!.orgId, membershipId: staffOrg!.staffId, roleKey: staffOrg!.roleKey };
    return true;
  }
}
