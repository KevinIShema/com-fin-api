import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Query, ConflictException, ForbiddenException } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { PreferMembershipContext } from '../../common/tenancy/decorators/prefer-membership-context.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import { IdempotencyKey } from '../../common/http/decorators/idempotency-key.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { PendingContributionsService } from './pending-contributions.service';
import { RecordContributionDto } from './dto/record-contribution.dto';
import { ClaimContributionDto } from './dto/claim-contribution.dto';
import { RejectContributionDto } from './dto/reject-contribution.dto';
import { ListPendingContributionsQueryDto } from './dto/list-pending-contributions.query.dto';
import { PendingContributionListResponseDto, PendingContributionResponseDto } from './dto/pending-contribution.response.dto';
import { ClaimMembershipMismatchError, PaymentClaimNotFoundError, PaymentClaimNotPendingError } from './domain/pending-contribution.errors';

@ApiTags('pending-contributions')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('savings')
@Controller({ path: 'organisations/:orgId/pending-contributions', version: '1' })
export class PendingContributionsController {
  constructor(private readonly service: PendingContributionsService) {}

  @Get()
  @RequiresPermission('read', 'PaymentClaim')
  @ApiOkResponse({ type: PendingContributionListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListPendingContributionsQueryDto,
  ): Promise<PendingContributionListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.list(orgId, this.callerOf(tenant, user), {
      page,
      pageSize,
      status: query.status,
    });
    return { data: items, page, pageSize, total };
  }

  @Get(':id')
  @RequiresPermission('read', 'PaymentClaim')
  @ApiOkResponse({ type: PendingContributionResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PendingContributionResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.get(orgId, this.callerOf(tenant, user), id));
  }

  @Post()
  @RequiresPermission('create', 'PaymentClaim')
  @Audited('payment_claim.record', 'PaymentClaim')
  @ApiCreatedResponse({ type: PendingContributionResponseDto })
  async record(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: RecordContributionDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<PendingContributionResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.record(orgId, this.callerOf(tenant, user), dto, idempotencyKey));
  }

  @Post('claim')
  @PreferMembershipContext()
  @RequiresPermission('create', 'PaymentClaim')
  @Audited('payment_claim.claim', 'PaymentClaim')
  @ApiCreatedResponse({ type: PendingContributionResponseDto })
  async claim(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: ClaimContributionDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<PendingContributionResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.claim(orgId, this.callerOf(tenant, user), dto, idempotencyKey));
  }

  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'PaymentClaim')
  @Audited('payment_claim.verify', 'PaymentClaim')
  @ApiOkResponse({ type: PendingContributionResponseDto })
  async verify(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<PendingContributionResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.verify(orgId, this.callerOf(tenant, user), id, idempotencyKey));
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'PaymentClaim')
  @Audited('payment_claim.reject', 'PaymentClaim')
  @ApiOkResponse({ type: PendingContributionResponseDto })
  async reject(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectContributionDto,
  ): Promise<PendingContributionResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.reject(orgId, this.callerOf(tenant, user), id, dto.rejectionReason));
  }

  private callerOf(tenant: TenantRequestContext, user: AuthenticatedUser) {
    return { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey };
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof PaymentClaimNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof PaymentClaimNotPendingError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof ClaimMembershipMismatchError) throw new ForbiddenException(err.message, { cause: err });
      throw err;
    }
  }
}
