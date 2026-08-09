import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service';
import { AccountService } from './account.service';
import { LedgerRepository } from './repositories/ledger.repository';
import { AccountRepository } from './repositories/account.repository';
import { LedgerController } from './ledger.controller';
import { AccountsController } from './accounts.controller';

@Module({
  controllers: [LedgerController, AccountsController],
  providers: [LedgerService, AccountService, LedgerRepository, AccountRepository],
  exports: [LedgerService, AccountService],
})
export class LedgerModule {}
