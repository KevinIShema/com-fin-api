import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { PendingContributionsController } from './pending-contributions.controller';
import { PendingContributionsService } from './pending-contributions.service';
import { PaymentClaimRepository } from './repositories/payment-claim.repository';

@Module({
  imports: [LedgerModule],
  controllers: [PendingContributionsController],
  providers: [PendingContributionsService, PaymentClaimRepository],
  exports: [PaymentClaimRepository, PendingContributionsService],
})
export class PendingContributionsModule {}
