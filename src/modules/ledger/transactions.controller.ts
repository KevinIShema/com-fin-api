import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { TransactionNotFoundError } from './domain/receipt.errors';
import { ListPaymentsQueryDto } from './dto/list-payments.query.dto';
import {
  LedgerEntryResponseDto,
  TransactionListResponseDto,
  TransactionResponseDto,
} from './dto/transaction.response.dto';
import { TransactionQueryService } from './payments.service';

@ApiTags('payments')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/transactions', version: '1' })
export class TransactionsController {
  constructor(private readonly transactionQueryService: TransactionQueryService) {}

  @Get()
  @RequiresPermission('read', 'Transaction')
  @ApiOkResponse({ type: TransactionListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListPaymentsQueryDto,
  ): Promise<TransactionListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.transactionQueryService.list(orgId, { page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Get(':transactionId')
  @RequiresPermission('read', 'Transaction')
  @ApiOkResponse({ type: TransactionResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<TransactionResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.transactionQueryService.get(orgId, transactionId));
  }

  @Get(':transactionId/ledger-entries')
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: [LedgerEntryResponseDto] })
  async listLedgerEntries(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('transactionId', ParseUUIDPipe) transactionId: string,
  ): Promise<LedgerEntryResponseDto[]> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.transactionQueryService.listLedgerEntries(orgId, transactionId));
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof TransactionNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
