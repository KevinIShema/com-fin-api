import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { MeetingsModule } from '../meetings/meetings.module';
import { PolicyModule } from '../policy/policy.module';
import { ObligationsController } from './obligations.controller';
import { ObligationsListener } from './obligations.listener';
import { ObligationsService } from './obligations.service';
import { ObligationRepository } from './repositories/obligation.repository';

@Module({
  imports: [LedgerModule, MeetingsModule, PolicyModule],
  controllers: [ObligationsController],
  providers: [ObligationsService, ObligationRepository, ObligationsListener],
  exports: [ObligationsService, ObligationRepository],
})
export class ObligationsModule {}
