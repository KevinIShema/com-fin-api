import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import { PlatformBypassPrismaService } from '../../../common/prisma/platform-bypass-prisma.service';
import type { OrganisationModuleRecord } from '../domain/organisation.types';

@Injectable()
export class OrganisationModuleRepository {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly platformBypass: PlatformBypassPrismaService,
  ) {}

  /** Org-scoped read — used by an org's own admin viewing what's enabled for them. */
  async listForOrg(orgId: string): Promise<OrganisationModuleRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.organisationModule.findMany({ where: { orgId }, orderBy: { moduleKey: 'asc' } });
    return rows.map(this.toRecord);
  }

  /**
   * Platform-only write, via the bypass connection — module tier/feature access
   * is decided by platform staff, not the org's own admin (see com-fin-admin's
   * own module-status-list comment: it exposes no toggle for this reason).
   */
  async toggle(orgId: string, moduleKey: string, enabled: boolean, enabledBy: string): Promise<OrganisationModuleRecord> {
    const row = await this.platformBypass.organisationModule.upsert({
      where: { orgId_moduleKey: { orgId, moduleKey } },
      update: { enabled, enabledAt: enabled ? new Date() : null, enabledBy: enabled ? enabledBy : null },
      create: { orgId, moduleKey, enabled, enabledAt: enabled ? new Date() : null, enabledBy: enabled ? enabledBy : null },
    });
    return this.toRecord(row);
  }

  async updateConfig(orgId: string, moduleKey: string, config: Record<string, unknown>): Promise<OrganisationModuleRecord> {
    const tx = this.tenantContext.getClient();
    const jsonConfig = config as Prisma.InputJsonValue;
    const row = await tx.organisationModule.upsert({
      where: { orgId_moduleKey: { orgId, moduleKey } },
      update: { config: jsonConfig },
      create: { orgId, moduleKey, enabled: false, config: jsonConfig },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    moduleKey: string;
    enabled: boolean;
    config: unknown;
    enabledAt: Date | null;
    enabledBy: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): OrganisationModuleRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      moduleKey: row.moduleKey,
      enabled: row.enabled,
      config: (row.config as Record<string, unknown> | null) ?? null,
      enabledAt: row.enabledAt,
      enabledBy: row.enabledBy,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
