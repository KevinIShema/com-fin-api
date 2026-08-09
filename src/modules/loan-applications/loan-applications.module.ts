import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { LoanApplicationsController } from './loan-applications.controller';
import { LoanApplicationsService } from './loan-applications.service';
import { LoanApplicationRepository } from './repositories/loan-application.repository';
import { LoanApplicationCommentRepository } from './repositories/loan-application-comment.repository';

@Module({
  imports: [LedgerModule],
  controllers: [LoanApplicationsController],
  providers: [LoanApplicationsService, LoanApplicationRepository, LoanApplicationCommentRepository],
  exports: [LoanApplicationRepository],
})
export class LoanApplicationsModule {}
