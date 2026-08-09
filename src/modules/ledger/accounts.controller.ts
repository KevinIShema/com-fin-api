import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { AccountService } from './account.service';
import { ListAccountsQueryDto } from './dto/list-accounts.query.dto';
import { AccountBalanceResponseDto } from './dto/account-balance.response.dto';
import { AccountListResponseDto } from './dto/account.response.dto';

@ApiTags('payments')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/accounts', version: '1' })
export class AccountsController {
  constructor(private readonly accountService: AccountService) {}

  @Get()
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: AccountListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListAccountsQueryDto,
  ): Promise<AccountListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.accountService.list(orgId, { page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Get(':accountId/balance')
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: AccountBalanceResponseDto })
  async getBalance(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('accountId', ParseUUIDPipe) accountId: string,
  ): Promise<AccountBalanceResponseDto> {
    assertOrgMatch(orgId, tenant);
    const account = await this.accountService.findById(orgId, accountId);
    if (!account) {
      throw new NotFoundException('Account not found.');
    }
    const balance = await this.accountService.getBalance(orgId, accountId);
    return {
      accountId,
      balance: bigintToSafeNumber(balance),
      asOf: new Date(),
    };
  }
}
