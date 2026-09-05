import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Query, ConflictException, ForbiddenException } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { PreferMembershipContext } from '../../common/tenancy/decorators/prefer-membership-context.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import { IdempotencyKey } from '../../common/http/decorators/idempotency-key.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { LoanRepaymentsService } from './loan-repayments.service';
import { RecordRepaymentDto } from './dto/record-repayment.dto';
import { ClaimRepaymentDto } from './dto/claim-repayment.dto';
import { RejectRepaymentDto } from './dto/reject-repayment.dto';
import { ListLoanRepaymentsQueryDto } from './dto/list-loan-repayments.query.dto';
import { LoanRepaymentListResponseDto, LoanRepaymentResponseDto } from './dto/loan-repayment.response.dto';
import {
  LoanApplicationNotRepayableError,
  LoanRepaymentNotFoundError,
  LoanRepaymentNotPendingError,
  RepaymentMembershipMismatchError,
} from './domain/loan-repayment.errors';

@ApiTags('loan-repayments')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('loans')
@Controller({ path: 'organisations/:orgId/loan-repayments', version: '1' })
export class LoanRepaymentsController {
  constructor(private readonly service: LoanRepaymentsService) {}

  @Get()
  @RequiresPermission('read', 'LoanRepayment')
  @ApiOkResponse({ type: LoanRepaymentListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListLoanRepaymentsQueryDto,
  ): Promise<LoanRepaymentListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.list(orgId, this.callerOf(tenant, user), {
      loanApplicationId: query.loanApplicationId,
      page,
      pageSize,
    });
    return { data: items, page, pageSize, total };
  }

  @Get(':id')
  @RequiresPermission('read', 'LoanRepayment')
  @ApiOkResponse({ type: LoanRepaymentResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LoanRepaymentResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.get(orgId, this.callerOf(tenant, user), id));
  }

  @Post()
  @RequiresPermission('create', 'LoanRepayment')
  @Audited('loan_repayment.record', 'LoanRepayment')
  @ApiCreatedResponse({ type: LoanRepaymentResponseDto })
  async record(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: RecordRepaymentDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<LoanRepaymentResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.record(orgId, this.callerOf(tenant, user), dto, idempotencyKey));
  }

  @Post('claim')
  @PreferMembershipContext()
  @RequiresPermission('create', 'LoanRepayment')
  @Audited('loan_repayment.claim', 'LoanRepayment')
  @ApiCreatedResponse({ type: LoanRepaymentResponseDto })
  async claim(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: ClaimRepaymentDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<LoanRepaymentResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.claim(orgId, this.callerOf(tenant, user), dto, idempotencyKey));
  }

  @Post(':id/verify')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'LoanRepayment')
  @Audited('loan_repayment.verify', 'LoanRepayment')
  @ApiOkResponse({ type: LoanRepaymentResponseDto })
  async verify(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<LoanRepaymentResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.verify(orgId, this.callerOf(tenant, user), id, idempotencyKey));
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'LoanRepayment')
  @Audited('loan_repayment.reject', 'LoanRepayment')
  @ApiOkResponse({ type: LoanRepaymentResponseDto })
  async reject(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectRepaymentDto,
  ): Promise<LoanRepaymentResponseDto> {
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
      if (err instanceof LoanRepaymentNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof LoanRepaymentNotPendingError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof RepaymentMembershipMismatchError) throw new ForbiddenException(err.message, { cause: err });
      if (err instanceof LoanApplicationNotRepayableError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }
}
