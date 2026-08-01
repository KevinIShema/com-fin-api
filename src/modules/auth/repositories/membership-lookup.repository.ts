import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { ActiveMembershipRecord } from '../domain/auth.types';

/**
 * Reads a user's own active memberships across every organisation they belong to
 * — needed at login/refresh time, before any single organisation is selected.
 * Uses TenantContextService.withUserScope() (sets `app.current_user_id`, not
 * `app.current_org_id`) rather than the platform_bypass role: the membership RLS
 * policy has a second permissive clause scoped to `user_id`, so this can only ever
 * return the caller's own rows, never another user's — no RLS bypass needed.
 */
@Injectable()
export class MembershipLookupRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async findActiveMembershipsForUser(userId: string): Promise<ActiveMembershipRecord[]> {
    return this.tenantContext.withUserScope(userId, async (tx) => {
      const rows = await tx.membership.findMany({
        where: { userId, status: 'active' },
        include: { org: { select: { name: true } }, role: { select: { key: true } } },
      });
      return rows.map((row) => ({
        membershipId: row.id,
        orgId: row.orgId,
        orgName: row.org.name,
        roleKey: row.role.key,
      }));
    });
  }

  async findActiveMembership(userId: string, orgId: string): Promise<ActiveMembershipRecord | null> {
    return this.tenantContext.withUserScope(userId, async (tx) => {
      const row = await tx.membership.findFirst({
        where: { userId, orgId, status: 'active' },
        include: { org: { select: { name: true } }, role: { select: { key: true } } },
      });
      if (!row) return null;
      return { membershipId: row.id, orgId: row.orgId, orgName: row.org.name, roleKey: row.role.key };
    });
  }
}
