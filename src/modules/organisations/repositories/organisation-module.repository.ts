import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import { PlatformBypassPrismaService } from '../../../common/prisma/platform-bypass-prisma.service';
import { DEFAULT_ORG_MODULE_KEYS, type OrganisationModuleRecord } from '../domain/organisation.types';

@Injectable()
export class OrganisationModuleRepository {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly platformBypass: PlatformBypassPrismaService,
  ) {}

  /** Org-scoped read — used by an org's own admin viewing what's enabled for them. */
  async listForOrg(orgId: string): Promise<OrganisationModuleRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await this.findOrBackfill(tx, orgId);
    return rows.map(this.toRecord);
  }

  /**
   * Same read as listForOrg, but opens its own org-scoped transaction. Used by
   * SkipOrgContext platform/dual-access handlers that have no TenancyInterceptor
   * client on the ALS.
   */
  async listForOrgScoped(orgId: string): Promise<OrganisationModuleRecord[]> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const rows = await this.findOrBackfill(tx, orgId);
      return rows.map(this.toRecord);
    });
  }

  /**
   * Platform-staff read via the bypass connection — GET /organisations/:orgId/modules
   * is called from com-fin-platform with no X-Org-Id (platform staff have no seat
   * in the org), so the tenant-scoped path cannot serve it.
   */
  async listForOrgAsPlatform(orgId: string): Promise<OrganisationModuleRecord[]> {
    const rows = await this.findOrBackfill(this.platformBypass, orgId);
    return rows.map(this.toRecord);
  }

  /**
   * Idempotent: inserts the baseline catalogue if this org has zero module rows
   * (legacy registrations that predate default-module creation, or a nested
   * create that RLS swallowed). Does not re-enable a module the operator has
   * deliberately turned off — those orgs already have rows.
   */
  async ensureDefaults(orgId: string): Promise<void> {
    await this.platformBypass.organisationModule.createMany({
      data: DEFAULT_ORG_MODULE_KEYS.map((moduleKey) => ({
        orgId,
        moduleKey,
        enabled: true,
        enabledAt: new Date(),
      })),
      skipDuplicates: true,
    });
  }

  private async findOrBackfill(
    client: Prisma.TransactionClient | PlatformBypassPrismaService,
    orgId: string,
  ) {
    let rows = await client.organisationModule.findMany({ where: { orgId }, orderBy: { moduleKey: 'asc' } });
    const present = new Set(rows.map((row) => row.moduleKey));
    const missing = DEFAULT_ORG_MODULE_KEYS.filter((key) => !present.has(key));
    if (missing.length > 0) {
      await this.platformBypass.organisationModule.createMany({
        data: missing.map((moduleKey) => ({
          orgId,
          moduleKey,
          enabled: true,
          enabledAt: new Date(),
        })),
        skipDuplicates: true,
      });
      rows = await client.organisationModule.findMany({ where: { orgId }, orderBy: { moduleKey: 'asc' } });
      if (rows.length < DEFAULT_ORG_MODULE_KEYS.length) {
        rows = await this.platformBypass.organisationModule.findMany({
          where: { orgId },
          orderBy: { moduleKey: 'asc' },
        });
      }
    }
    return rows;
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
