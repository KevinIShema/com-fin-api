import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { OrganisationsModule } from '../organisations/organisations.module';
import { ContributionSchedulesModule } from '../contribution-schedules/contribution-schedules.module';
import { PendingContributionsModule } from '../pending-contributions/pending-contributions.module';
import { StatementsModule } from '../statements/statements.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { RotationModule } from '../rotation/rotation.module';
import {
  MemberAttendanceController,
  MemberDashboardController,
  MemberSavingsController,
} from './member-portal.controller';
import { MemberAuthController } from './member-auth.controller';
import { MemberMembershipsService } from './member-memberships.service';
import { MemberSavingsService } from './member-savings.service';
import { MemberDashboardService } from './member-dashboard.service';
import { MemberMeetingsService } from './member-meetings.service';
import { MemberAttendanceService } from './member-attendance.service';

@Module({
  imports: [
    LedgerModule,
    OrganisationsModule,
    ContributionSchedulesModule,
    PendingContributionsModule,
    StatementsModule,
    MeetingsModule,
    RotationModule,
  ],
  controllers: [MemberAuthController, MemberDashboardController, MemberSavingsController, MemberAttendanceController],
  providers: [
    MemberMembershipsService,
    MemberSavingsService,
    MemberDashboardService,
    MemberAttendanceService,
  ],
})
export class MemberPortalModule {}
