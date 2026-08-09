import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { ContributionSchedulesModule } from '../contribution-schedules/contribution-schedules.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { MembershipsModule } from '../memberships/memberships.module';
import { MemberDashboardController } from './member-dashboard.controller';
import { MemberDashboardService } from './member-dashboard.service';
import { RotationSummaryRepository } from './repositories/rotation-summary.repository';

@Module({
  imports: [LedgerModule, ContributionSchedulesModule, MeetingsModule, MembershipsModule],
  controllers: [MemberDashboardController],
  providers: [MemberDashboardService, RotationSummaryRepository],
})
export class MemberDashboardModule {}
