import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { PaginationQueryDto } from '../../common/pagination/pagination-query.dto';
import { AccountService } from './account.service';
import { AccountListResponseDto } from './dto/account.response.dto';

/**
 * Org-scoped, matching every other module's `organisations/:orgId/...`
 * convention — kept separate from LedgerController (`/ledger/...`, a
 * pre-existing outlier not following that convention) rather than migrating
 * that controller's existing, already-in-use routes. Exists to unblock
 * com-fin-admin's member profile balance display
 * (features/members/hooks.ts's useOrgMemberSavingsAccount), which already
 * calls useAccounts(orgId) against this exact path — a 404 today.
 */
@ApiTags('ledger')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/accounts', version: '1' })
export class AccountsController {
  constructor(private readonly accountService: AccountService) {}

  @Get()
  @RequiresPermission('read', 'Account')
  @ApiOkResponse({ type: AccountListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: PaginationQueryDto,
  ): Promise<AccountListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.accountService.listAccounts(orgId, page, pageSize);
    return { data: items, page, pageSize, total };
  }
}
