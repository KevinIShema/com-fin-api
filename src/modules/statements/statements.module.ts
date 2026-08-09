import { Module } from '@nestjs/common';
import { LedgerModule } from '../ledger/ledger.module';
import { StatementsController } from './statements.controller';
import { StatementsService } from './statements.service';
import { StatementRepository } from './repositories/statement.repository';

@Module({
  imports: [LedgerModule],
  controllers: [StatementsController],
  providers: [StatementsService, StatementRepository],
  exports: [StatementsService],
})
export class StatementsModule {}
