import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { ContributionSchedulesModule } from '../contribution-schedules/contribution-schedules.module';
import { RotationController } from './rotation.controller';
import { RotationService } from './rotation.service';
import { RotationQueueRepository } from './repositories/rotation-queue.repository';

@Module({
  imports: [LedgerModule, ContributionSchedulesModule],
  controllers: [RotationController],
  providers: [RotationService, RotationQueueRepository],
  exports: [RotationService],
})
export class RotationModule {}
