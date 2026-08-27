import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { PlatformBypassPrismaService } from '../../common/prisma/platform-bypass-prisma.service';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { LoanApplicationsService } from './loan-applications.service';

const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Daily sweep that expires committee loan applications left un-decided past
 * their org's approval.expiresAfterDays (see
 * LoanApplicationsService.expireStaleApplicationsForOrg). Mirrors
 * LoanOverdueEnforcementCron: PlatformBypassPrismaService only to discover
 * which orgs have candidate rows, then all real work inside that org's
 * RLS-scoped transaction.
 */
@Injectable()
export class LoanApplicationExpiryCron {
  private readonly logger = new Logger(LoanApplicationExpiryCron.name);

  constructor(
    private readonly platformBypass: PlatformBypassPrismaService,
    private readonly tenantContext: TenantContextService,
    private readonly service: LoanApplicationsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async run(): Promise<{ orgsProcessed: number; expired: number }> {
    // A generous fixed floor — the real per-org cutoff is applied in the
    // service from each org's policy; this just narrows the org scan.
    const floor = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const rows = await this.platformBypass.loanApplication.findMany({
      where: { status: { in: ['pending', 'under_review'] }, createdAt: { lt: floor } },
      select: { orgId: true },
      distinct: ['orgId'],
    });

    let expired = 0;
    for (const { orgId } of rows) {
      try {
        expired += await this.forOrg(orgId);
      } catch (err) {
        this.logger.error(`Loan application expiry failed for org ${orgId}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
    this.logger.log(`Loan application expiry run complete: ${rows.length} org(s), ${expired} expired.`);
    return { orgsProcessed: rows.length, expired };
  }

  private forOrg(orgId: string): Promise<number> {
    const requestId = `cron:loan-application-expiry:${randomUUID()}`;
    return this.tenantContext.withOrgScope(orgId, (tx) =>
      this.tenantContext.run(
        { orgId, userId: SYSTEM_ACTOR_ID, membershipId: SYSTEM_ACTOR_ID, roleKey: 'system', tx, requestId },
        () => this.service.expireStaleApplicationsForOrg(orgId),
      ),
    );
  }
}
