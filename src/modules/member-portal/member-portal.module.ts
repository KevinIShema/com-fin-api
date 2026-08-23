import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { OrganisationsModule } from '../organisations/organisations.module';
import { ContributionSchedulesModule } from '../contribution-schedules/contribution-schedules.module';
import { PendingContributionsModule } from '../pending-contributions/pending-contributions.module';
import { StatementsModule } from '../statements/statements.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { RotationModule } from '../rotation/rotation.module';
import { LoanApplicationsModule } from '../loan-applications/loan-applications.module';
import { ObligationsModule } from '../obligations/obligations.module';
import { MemberMessagesModule } from '../member-messages/member-messages.module';
import {
  MemberAttendanceController,
  MemberDashboardController,
  MemberLoansController,
  MemberSavingsController,
} from './member-portal.controller';
import { MemberAuthController } from './member-auth.controller';
import { MemberInvitesController } from './member-invites.controller';
import { MemberMessagesPortalController } from './member-messages-portal.controller';
import { MemberMembershipsService } from './member-memberships.service';
import { MemberSavingsService } from './member-savings.service';
import { MemberDashboardService } from './member-dashboard.service';
import { MemberContributionsService } from './member-contributions.service';
import { MemberAttendanceService } from './member-attendance.service';
import { MemberLoansService } from './member-loans.service';

@Module({
  imports: [
    LedgerModule,
    MembershipsModule,
    OrganisationsModule,
    ContributionSchedulesModule,
    PendingContributionsModule,
    StatementsModule,
    MeetingsModule,
    RotationModule,
    LoanApplicationsModule,
    ObligationsModule,
    MemberMessagesModule,
  ],
  controllers: [
    MemberAuthController,
    MemberInvitesController,
    MemberDashboardController,
    MemberSavingsController,
    MemberAttendanceController,
    MemberLoansController,
    MemberMessagesPortalController,
  ],
  providers: [
    MemberMembershipsService,
    MemberSavingsService,
    MemberDashboardService,
    MemberAttendanceService,
    MemberContributionsService,
    MemberLoansService,
  ],
})
export class MemberPortalModule {}
