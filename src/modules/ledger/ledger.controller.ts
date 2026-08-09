import { Body, ConflictException, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { IdempotencyKey } from '../../common/http/decorators/idempotency-key.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { AccountService } from './account.service';
import { LedgerService } from './ledger.service';
import { AccountBalanceResponseDto } from './dto/account-balance.response.dto';
import { ListAccountEntriesQueryDto } from './dto/list-account-entries.query.dto';
import { LedgerEntryListResponseDto } from './dto/ledger-entry.response.dto';
import { ListTransactionsQueryDto } from './dto/list-transactions.query.dto';
import { TransactionListResponseDto, TransactionResponseDto } from './dto/transaction.response.dto';
import { ReverseTransactionDto } from './dto/reverse-transaction.dto';
import { TransactionAlreadyReversedError, TransactionNotFoundError } from './domain/ledger.errors';
import type { PostedTransaction, TransactionType } from './domain/ledger.types';

@ApiTags('ledger')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller('ledger')
export class LedgerController {
  constructor(
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
  ) {}

  @Get('accounts/:accountId/balance')
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: AccountBalanceResponseDto })
  async getBalance(
    @CurrentOrg() org: TenantRequestContext,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<AccountBalanceResponseDto> {
    const balance = await this.accountService.getBalance(org.orgId, accountId);
    return { accountId, balance: balance.toString() };
  }

  @Get('accounts/:accountId/entries')
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: LedgerEntryListResponseDto })
  async listAccountEntries(
    @CurrentOrg() org: TenantRequestContext,
    @Param('accountId', ParseUUIDPipe) accountId: string,
    @Query() query: ListAccountEntriesQueryDto,
  ): Promise<LedgerEntryListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.ledgerService.listAccountEntries(org.orgId, accountId, { page, pageSize });
    return {
      data: items.map((e) => ({
        id: e.id,
        accountId: e.accountId,
        direction: e.direction,
        amount: e.amount.toString(),
        createdAt: e.createdAt,
        transactionId: e.transactionId,
        transactionType: e.transactionType,
        transactionDescription: e.transactionDescription,
        occurredAt: e.occurredAt,
      })),
      page,
      pageSize,
      total,
    };
  }

  @Get('transactions')
  @RequiresPermission('read', 'Transaction')
  @ApiOkResponse({ type: TransactionListResponseDto })
  async listTransactions(
    @CurrentOrg() org: TenantRequestContext,
    @Query() query: ListTransactionsQueryDto,
  ): Promise<TransactionListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.ledgerService.listTransactions(org.orgId, {
      transactionType: query.transactionType as TransactionType | undefined,
      occurredAfter: query.occurredAfter ? new Date(query.occurredAfter) : undefined,
      occurredBefore: query.occurredBefore ? new Date(query.occurredBefore) : undefined,
      page,
      pageSize,
    });
    return { data: items.map(this.toTransactionDto), page, pageSize, total };
  }

  @Get('transactions/:id')
  @RequiresPermission('read', 'Transaction')
  @ApiOkResponse({ type: TransactionResponseDto })
  async getTransaction(
    @CurrentOrg() org: TenantRequestContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransactionResponseDto> {
    try {
      const transaction = await this.ledgerService.getTransaction(org.orgId, id);
      return this.toTransactionDto(transaction);
    } catch (err) {
      if (err instanceof TransactionNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Post('transactions/:id/reverse')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('reverse', 'Transaction')
  @Audited('transaction.reverse', 'Transaction')
  @ApiOkResponse({ type: TransactionResponseDto })
  async reverseTransaction(
    @CurrentOrg() org: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReverseTransactionDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<TransactionResponseDto> {
    try {
      const reversal = await this.ledgerService.reverseTransaction(org.orgId, id, dto.reason, user.id, idempotencyKey);
      return this.toTransactionDto(reversal);
    } catch (err) {
      if (err instanceof TransactionNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof TransactionAlreadyReversedError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  private toTransactionDto(transaction: PostedTransaction): TransactionResponseDto {
    return {
      id: transaction.id,
      orgId: transaction.orgId,
      transactionType: transaction.transactionType,
      description: transaction.description,
      idempotencyKey: transaction.idempotencyKey,
      initiatedBy: transaction.initiatedBy,
      occurredAt: transaction.occurredAt,
      legs: transaction.legs.map((leg) => ({ accountId: leg.accountId, direction: leg.direction, amount: leg.amount.toString() })),
    };
  }
}
