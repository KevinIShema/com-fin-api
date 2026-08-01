import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { AccountService } from './account.service';
import { AccountBalanceResponseDto } from './dto/account-balance.response.dto';

@ApiTags('ledger')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller('ledger')
export class LedgerController {
  constructor(private readonly accountService: AccountService) {}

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
}
