import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { ObligationsModule } from '../obligations/obligations.module';
import { PolicyModule } from '../policy/policy.module';
import { LoanApplicationsController } from './loan-applications.controller';
import { LoanApplicationsService } from './loan-applications.service';
import { LoanApplicationRepository } from './repositories/loan-application.repository';
import { LoanApplicationCommentRepository } from './repositories/loan-application-comment.repository';
import { LoanApplicationVoteRepository } from './repositories/loan-application-vote.repository';
import { LoanApplicationExpiryCron } from './loan-application-expiry.cron';

@Module({
  imports: [LedgerModule, ObligationsModule, PolicyModule],
  controllers: [LoanApplicationsController],
  providers: [
    LoanApplicationsService,
    LoanApplicationRepository,
    LoanApplicationCommentRepository,
    LoanApplicationVoteRepository,
    LoanApplicationExpiryCron,
  ],
  exports: [LoanApplicationRepository, LoanApplicationsService],
})
export class LoanApplicationsModule {}
