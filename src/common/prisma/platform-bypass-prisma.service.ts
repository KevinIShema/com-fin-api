import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import type { AppConfig } from '../../config/configuration';

/**
 * Connects using the `platform_bypass` role (BYPASSRLS). This is a deliberate,
 * audited crack in the RLS wall — it must never be used to serve an ordinary
 * tenant-facing request. Legitimate consumers are exclusively platform-panel
 * repositories acting on behalf of an already-verified platform-role caller
 * (enforced upstream by `RequiresPlatformRoleGuard`), where the operation
 * genuinely spans organisations or targets one with no tenant session at all:
 *  - `AuditLogRepository` — platform-attributed audit writes/reads
 *    (org_id IS NULL rows, and cross-org search for the platform audit log).
 *  - `OrganisationRepository` — cross-org member-count aggregation, founding-admin
 *    bootstrap writes, and module-toggle writes (an org a platform staffer is
 *    approving/configuring has no tenant session to write through).
 *  - `MembershipRepository` — cross-org member transfer.
 *  - `PlatformDashboardRepository` — cross-org aggregate counts.
 * Do not inject this into anything that serves a normal org-scoped request path —
 * those must keep going through `TenantContextService`/RLS as usual. When a query
 * only needs one specific user's own cross-org rows (not "every row in every org"),
 * prefer `TenantContextService.withUserScope()` instead — it needs no bypass at all.
 */
@Injectable()
export class PlatformBypassPrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PlatformBypassPrismaService.name);

  constructor(config: ConfigService<AppConfig, true>) {
    super({
      datasources: { db: { url: config.get('database', { infer: true }).platformBypassUrl } },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Connected to Postgres as platform_bypass (audit writes only)');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
