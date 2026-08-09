import { Module } from '@nestjs/common';
import { ContributionSchedulesController } from './contribution-schedules.controller';
import { ContributionSchedulesService } from './contribution-schedules.service';
import { ContributionScheduleRepository } from './repositories/contribution-schedule.repository';

@Module({
  controllers: [ContributionSchedulesController],
  providers: [ContributionSchedulesService, ContributionScheduleRepository],
  exports: [ContributionSchedulesService, ContributionScheduleRepository],
})
export class ContributionSchedulesModule {}
