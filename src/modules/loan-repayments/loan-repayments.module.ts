import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { LoanApplicationsModule } from '../loan-applications/loan-applications.module';
import { ObligationsModule } from '../obligations/obligations.module';
import { LoanRepaymentsController } from './loan-repayments.controller';
import { LoanRepaymentsService } from './loan-repayments.service';
import { LoanRepaymentRepository } from './repositories/loan-repayment.repository';

@Module({
  imports: [LedgerModule, LoanApplicationsModule, ObligationsModule],
  controllers: [LoanRepaymentsController],
  providers: [LoanRepaymentsService, LoanRepaymentRepository],
})
export class LoanRepaymentsModule {}
