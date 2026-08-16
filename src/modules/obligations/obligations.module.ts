import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { PolicyModule } from '../policy/policy.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ObligationsController } from './obligations.controller';
import { ObligationsListener } from './obligations.listener';
import { ObligationsService } from './obligations.service';
import { ObligationRepository } from './repositories/obligation.repository';
import { LoanOverdueEnforcementCron } from './loan-overdue-enforcement.cron';

@Module({
  imports: [LedgerModule, MeetingsModule, PolicyModule, NotificationsModule],
  controllers: [ObligationsController],
  providers: [ObligationsService, ObligationRepository, ObligationsListener, LoanOverdueEnforcementCron],
  exports: [ObligationsService, ObligationRepository],
})
export class ObligationsModule {}
