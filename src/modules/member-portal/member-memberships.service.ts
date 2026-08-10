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
    const rows = await this.tenantContext.withUserScope(userId, async (tx) => {
      return tx.membership.findMany({
        where: { userId, status: 'active' },
        include: {
          org: true,
          role: { select: { key: true } },
        },
        orderBy: { joinedAt: 'asc' },
      });
    });

    const modulesByOrg = new Map<string, { moduleKey: string; enabled: boolean }[]>();
    for (const orgId of [...new Set(rows.map((row) => row.orgId))]) {
      const modules = await this.tenantContext.withOrgScope(orgId, async (tx) => {
        return tx.organisationModule.findMany({ where: { orgId } });
      });
      modulesByOrg.set(
        orgId,
        modules.map((mod) => ({ moduleKey: mod.moduleKey, enabled: mod.enabled })),
      );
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
  }
}

export function assertMemberCaller(tenant: TenantRequestContext): void {
  if (tenant.roleKey !== 'member') {
    throw new ForbiddenException('This endpoint is for organisation members only.');
  }
}
