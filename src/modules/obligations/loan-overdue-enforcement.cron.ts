import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { randomUUID } from 'node:crypto';
import { PlatformBypassPrismaService } from '../../common/prisma/platform-bypass-prisma.service';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { ObligationsService } from './obligations.service';

/**
 * Not a real user — this cron runs with no HTTP request/caller behind it.
 * Nothing downstream writes these values to a row (ObligationsService.assess
 * and NotificationsService.deliver never reference the caller's identity),
 * so a fixed sentinel is safe here purely to satisfy TenantStore's shape.
 */
const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000000';

/**
 * Daily sweep that applies every organisation's loans `enforcement.overdueActions`
 * ladder (notify_member / assess_late_fee) to loan installments past due — see
 * ObligationsService.runLoanOverdueEnforcementForOrg for the per-org logic.
 * `block_new_loan` is intentionally not handled here; it's enforced live at
 * loan-application time instead (see LoanApplicationsService.create).
 *
 * Cross-org by nature (this has to look at every organisation's overdue loans,
 * not one org per request), so it's the first legitimate cron consumer of
 * PlatformBypassPrismaService — used only to discover which orgs have overdue
 * loan installments at all; all the actual reads/writes for a given org then
 * run inside that org's normal RLS-scoped transaction via
 * TenantContextService.withOrgScope + run, exactly like a real request would.
 */
@Injectable()
export class LoanOverdueEnforcementCron {
  private readonly logger = new Logger(LoanOverdueEnforcementCron.name);

  constructor(
    private readonly platformBypass: PlatformBypassPrismaService,
    private readonly tenantContext: TenantContextService,
    private readonly obligationsService: ObligationsService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_1AM)
  async run(): Promise<void> {
    await this.runNow();
  }

  /** Also callable on demand (POST .../obligations/run-loan-enforcement) so admins don't have to wait for 1am to see it work. */
  async runNow(): Promise<{ orgsProcessed: number; notified: number; feesAssessed: number }> {
    const now = new Date();
    const rows = await this.platformBypass.memberObligation.findMany({
      where: {
        obligationType: 'loan_installment',
        status: { in: ['pending', 'overdue'] },
        dueDate: { lt: now },
      },
      select: { orgId: true },
      distinct: ['orgId'],
    });
    const orgIds = rows.map((row) => row.orgId);

    let notified = 0;
    let feesAssessed = 0;

    for (const orgId of orgIds) {
      try {
        const result = await this.runForOrg(orgId);
        notified += result.notified;
        feesAssessed += result.feesAssessed;
      } catch (err) {
        this.logger.error(`Loan overdue enforcement failed for org ${orgId}: ${err instanceof Error ? err.message : String(err)}`);
      }
    }

    this.logger.log(`Loan overdue enforcement run complete: ${orgIds.length} org(s) processed, ${notified} notified, ${feesAssessed} fee(s) assessed.`);
    return { orgsProcessed: orgIds.length, notified, feesAssessed };
  }

  private runForOrg(orgId: string): Promise<{ notified: number; feesAssessed: number }> {
    const requestId = `cron:loan-overdue-enforcement:${randomUUID()}`;
    return this.tenantContext.withOrgScope(orgId, (tx) =>
      this.tenantContext.run(
        { orgId, userId: SYSTEM_ACTOR_ID, membershipId: SYSTEM_ACTOR_ID, roleKey: 'system', tx, requestId },
        () => this.obligationsService.runLoanOverdueEnforcement(orgId),
      ),
    );
  }
}
