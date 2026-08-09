import { Module } from '@nestjs/common';
import { LedgerService } from './ledger.service';
import { AccountService } from './account.service';
import { LedgerRepository } from './repositories/ledger.repository';
import { AccountRepository } from './repositories/account.repository';
import { LedgerController } from './ledger.controller';
import { AccountsController } from './accounts.controller';
import { TransactionsController } from './transactions.controller';
import { ReceiptsController } from './receipts.controller';
import { ReceiptRepository } from './repositories/receipt.repository';
import { ReceiptService, TransactionQueryService } from './payments.service';

@Module({
  controllers: [LedgerController, AccountsController, TransactionsController, ReceiptsController],
  providers: [
    LedgerService,
    AccountService,
    LedgerRepository,
    AccountRepository,
    ReceiptRepository,
    ReceiptService,
    TransactionQueryService,
  ],
  exports: [LedgerService, AccountService, ReceiptService, LedgerRepository],
})
export class LedgerModule {}
