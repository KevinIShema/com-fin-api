import { ForbiddenException } from '@nestjs/common';
import type { TenantRequestContext } from '../auth/jwt-payload.interface';

/**
 * RequiresPermissionGuard's CASL check is coarse-grained: routes declare
 * @RequiresPermission(action, subjectType) with a bare subject TYPE (e.g.
 * 'Organisation'), not a real instance, so `ability.can(action, 'Organisation')`
 * only proves the caller's role has that permission *at all* — it does NOT prove
 * the specific :orgId in the URL is the org the caller is scoped to (that would
 * require passing a conditioned instance, which the guard never does). Routes
 * shaped as `/organisations/:orgId/...` must therefore explicitly assert the URL
 * param matches the tenant context OrgSelectedGuard resolved from the X-Org-Id
 * header — otherwise a caller could send a valid header for their own org while
 * putting a different org's id in the path and operate on data they don't own.
 * Call this first in every org-scoped handler that has a :orgId path param.
 */
export function assertOrgMatch(paramOrgId: string, tenant: TenantRequestContext): void {
  if (paramOrgId !== tenant.orgId) {
    throw new ForbiddenException('The selected organisation does not match the organisation in the request path.');
  }
}
