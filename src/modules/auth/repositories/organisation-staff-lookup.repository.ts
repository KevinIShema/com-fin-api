import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { ActiveStaffRecord } from '../domain/auth.types';

/**
 * Reads a user's own organisation-staff assignment — at most one, since
 * `organisation_staff.user_id` is globally unique — needed at login/refresh
 * time, before any organisation is selected. Uses
 * TenantContextService.withUserScope() (sets `app.current_user_id`) for the
 * same reason MembershipLookupRepository does: the RLS policy's second
 * permissive clause on `organisation_staff` mirrors `membership`'s, so this
 * can only ever return the caller's own row, never another user's.
 */
@Injectable()
export class OrganisationStaffLookupRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async findForUser(userId: string): Promise<ActiveStaffRecord | null> {
    return this.tenantContext.withUserScope(userId, async (tx) => {
      const row = await tx.organisationStaff.findFirst({
        where: { userId, status: 'active' },
        include: { org: { select: { name: true } }, role: { select: { key: true } } },
      });
      if (!row) return null;
      return { staffId: row.id, orgId: row.orgId, orgName: row.org.name, roleKey: row.role.key };
    });
  }
}
