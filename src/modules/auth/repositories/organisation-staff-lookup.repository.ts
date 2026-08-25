import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { ActiveStaffRecord } from '../domain/auth.types';

/**
 * Reads every organisation-staff assignment this user currently has — an
 * account can be staff of any number of orgs at once — needed at login/refresh
 * time, before any organisation is selected. Uses
 * TenantContextService.withUserScope() (sets `app.current_user_id`) for the
 * same reason MembershipLookupRepository does: the RLS policy's second
 * permissive clause on `organisation_staff` mirrors `membership`'s, so this
 * can only ever return the caller's own rows, never another user's.
 */
@Injectable()
export class OrganisationStaffLookupRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async findForUser(userId: string): Promise<ActiveStaffRecord[]> {
    return this.tenantContext.withUserScope(userId, async (tx) => {
      const rows = await tx.organisationStaff.findMany({
        where: { userId, status: 'active' },
        include: { org: { select: { name: true } }, role: { select: { key: true } } },
      });
      return rows.map((row) => ({ staffId: row.id, orgId: row.orgId, orgName: row.org.name, roleKey: row.role.key }));
    });
  }
}
