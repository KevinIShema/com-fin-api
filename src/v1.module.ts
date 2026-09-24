import { Module } from '@nestjs/common';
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
import { OrgDashboardModule } from './modules/org-dashboard/org-dashboard.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ObligationsModule } from './modules/obligations/obligations.module';
import { PolicyModule } from './modules/policy/policy.module';
import { LoanRepaymentsModule } from './modules/loan-repayments/loan-repayments.module';
import { MemberMessagesModule } from './modules/member-messages/member-messages.module';
import { EnquiriesModule } from './modules/enquiries/enquiries.module';
import { DataImportModule } from './modules/data-import/data-import.module';

/**
 * Every feature module that makes up the v1 API surface, in one place. Every
 * controller reached through these modules is pinned to `version: '1'`
 * (explicitly on the controller, or implicitly via main.ts's
 * `enableVersioning({ defaultVersion: '1' })`), so this module is the single
 * answer to "what ships under /v1".
 *
 * Shipping a v2: add a sibling `v2.module.ts` with its own feature modules
 * (controllers declaring `version: '2'`, or `version: ['1', '2']` for ones
 * that carry over unchanged) and import it alongside this one in
 * AppModule — v1 routes and behaviour stay untouched.
 */
@Module({
  imports: [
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
  ],
})
export class V1Module {}
