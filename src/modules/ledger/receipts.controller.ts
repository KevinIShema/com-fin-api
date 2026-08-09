import { Controller, Get, NotFoundException, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { ReceiptNotFoundError } from './domain/receipt.errors';
import { ListPaymentsQueryDto } from './dto/list-payments.query.dto';
import { ReceiptListResponseDto, ReceiptResponseDto } from './dto/receipt.response.dto';
import { ReceiptService } from './payments.service';

@ApiTags('payments')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/receipts', version: '1' })
export class ReceiptsController {
  constructor(private readonly receiptService: ReceiptService) {}

  @Get()
  @RequiresPermission('read', 'Receipt')
  @ApiOkResponse({ type: ReceiptListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListPaymentsQueryDto,
  ): Promise<ReceiptListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const issuedToMembershipId = tenant.roleKey === 'member' ? tenant.membershipId : undefined;
    const { items, total } = await this.receiptService.list(orgId, { page, pageSize, issuedToMembershipId });
    return { data: items, page, pageSize, total };
  }

  @Get(':receiptId')
  @RequiresPermission('read', 'Receipt')
  @ApiOkResponse({ type: ReceiptResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('receiptId', ParseUUIDPipe) receiptId: string,
  ): Promise<ReceiptResponseDto> {
    assertOrgMatch(orgId, tenant);
    const membershipScope = tenant.roleKey === 'member' ? tenant.membershipId : undefined;
    return this.runOrThrow(() => this.receiptService.get(orgId, receiptId, membershipScope));
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof ReceiptNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
