import { ForbiddenException, Injectable } from '@nestjs/common';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';

export interface MemberMembershipView {
  id: string;
  orgId: string;
  role: string;
  status: string;
  joinedAt: Date;
  organisation: {
    id: string;
    name: string;
    groupType: string;
    district: string;
    currency: string;
    defaultLanguage: string;
    logoUrl: string | null;
  };
  modules: { moduleKey: string; enabled: boolean }[];
}

@Injectable()
export class MemberMembershipsService {
  constructor(private readonly tenantContext: TenantContextService) {}

  async listForUser(userId: string): Promise<MemberMembershipView[]> {
    return this.tenantContext.withUserScope(userId, async (tx) => {
      const rows = await tx.membership.findMany({
        where: { userId, status: 'active' },
        include: {
          org: true,
          role: { select: { key: true } },
        },
        orderBy: { joinedAt: 'asc' },
      });
      const orgIds = rows.map((r) => r.orgId);
      const modules =
        orgIds.length === 0
          ? []
          : await tx.organisationModule.findMany({ where: { orgId: { in: orgIds } } });
      const modulesByOrg = new Map<string, { moduleKey: string; enabled: boolean }[]>();
      for (const mod of modules) {
        const list = modulesByOrg.get(mod.orgId) ?? [];
        list.push({ moduleKey: mod.moduleKey, enabled: mod.enabled });
        modulesByOrg.set(mod.orgId, list);
      }
      return rows.map((row) => ({
        id: row.id,
        orgId: row.orgId,
        role: row.role.key,
        status: row.status,
        joinedAt: row.joinedAt,
        organisation: {
          id: row.org.id,
          name: row.org.name,
          groupType: row.org.groupType,
          district: row.org.district,
          currency: row.org.currency,
          defaultLanguage: row.org.defaultLanguage,
          logoUrl: null,
        },
        modules: modulesByOrg.get(row.orgId) ?? [],
      }));
    });
  }
}

export function assertMemberCaller(tenant: TenantRequestContext): void {
  if (tenant.roleKey !== 'member') {
    throw new ForbiddenException('This endpoint is for organisation members only.');
  }
}
