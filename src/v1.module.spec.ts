import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { V1Module } from './v1.module';
import { AuthModule } from './modules/auth/auth.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { OrganisationsModule } from './modules/organisations/organisations.module';
import { MembershipsModule } from './modules/memberships/memberships.module';
import { PlatformStaffModule } from './modules/platform-staff/platform-staff.module';
import { PlatformUsersModule } from './modules/platform-users/platform-users.module';
import { AuditLogSearchModule } from './modules/audit-log/audit-log.module';
import { PlatformDashboardModule } from './modules/platform-dashboard/platform-dashboard.module';
import { ContributionSchedulesModule } from './modules/contribution-schedules/contribution-schedules.module';
import { PendingContributionsModule } from './modules/pending-contributions/pending-contributions.module';
import { StatementsModule } from './modules/statements/statements.module';
import { LoanApplicationsModule } from './modules/loan-applications/loan-applications.module';
import { MeetingsModule } from './modules/meetings/meetings.module';
import { RotationModule } from './modules/rotation/rotation.module';
import { MemberPortalModule } from './modules/member-portal/member-portal.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { OrgDashboardModule } from './modules/org-dashboard/org-dashboard.module';
import { ObligationsModule } from './modules/obligations/obligations.module';
import { PolicyModule } from './modules/policy/policy.module';
import { LoanRepaymentsModule } from './modules/loan-repayments/loan-repayments.module';
import { MemberMessagesModule } from './modules/member-messages/member-messages.module';
import { EnquiriesModule } from './modules/enquiries/enquiries.module';
import { DataImportModule } from './modules/data-import/data-import.module';

/**
 * Metadata-only checks (no Nest app bootstrap, no DB) — this just proves the
 * v1 aggregator is wired the way v1.module.ts's doc comment promises: every
 * current feature module is reachable through V1Module, and AppModule pulls
 * in V1Module itself rather than the feature modules directly.
 */
describe('V1Module', () => {
  const v1Imports: unknown[] = Reflect.getMetadata('imports', V1Module);

  it('aggregates every v1 feature module exactly once', () => {
    const expected = [
      AuthModule,
      LedgerModule,
      OrganisationsModule,
      MembershipsModule,
      PlatformStaffModule,
      PlatformUsersModule,
      AuditLogSearchModule,
      PlatformDashboardModule,
      ContributionSchedulesModule,
      PendingContributionsModule,
      StatementsModule,
      LoanApplicationsModule,
      MeetingsModule,
      RotationModule,
      MemberPortalModule,
      NotificationsModule,
      OrgDashboardModule,
      ObligationsModule,
      PolicyModule,
      LoanRepaymentsModule,
      MemberMessagesModule,
      EnquiriesModule,
      DataImportModule,
    ];

    expect(new Set(v1Imports).size).toBe(v1Imports.length);
    for (const featureModule of expected) {
      expect(v1Imports).toContain(featureModule);
    }
    expect(v1Imports).toHaveLength(expected.length);
  });

  // AppModule itself is never `import`ed here (in this file or any other
  // spec): its @Module() decorator argument runs NestConfigModule.forRoot()
  // eagerly at module-load time, which throws outside a fully configured
  // environment (see config.module.ts) — a plain env-agnostic source check
  // is enough to prove the wiring without paying that cost.
  it('is imported by AppModule, not bypassed by direct feature-module imports', () => {
    const appModuleSource = readFileSync(join(__dirname, 'app.module.ts'), 'utf8');

    expect(appModuleSource).toMatch(/imports:\s*\[[\s\S]*V1Module[\s\S]*\]/);
    expect(appModuleSource).not.toContain("from './modules/auth/auth.module'");
    expect(appModuleSource).not.toContain("from './modules/ledger/ledger.module'");
  });
});
