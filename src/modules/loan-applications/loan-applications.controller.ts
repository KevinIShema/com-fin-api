import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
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
import { LoanApplicationsService } from './loan-applications.service';
import { CreateLoanApplicationDto } from './dto/create-loan-application.dto';
import { AddLoanCommentDto } from './dto/add-loan-comment.dto';
import { ApproveLoanApplicationDto } from './dto/approve-loan-application.dto';
import { CastLoanVoteDto } from './dto/cast-loan-vote.dto';
import { RejectLoanApplicationDto } from './dto/reject-loan-application.dto';
import { ListLoanApplicationsQueryDto } from './dto/list-loan-applications.query.dto';
import {
  LoanApplicationCommentResponseDto,
  LoanApplicationDetailResponseDto,
  LoanApplicationListResponseDto,
  LoanApplicationSummaryResponseDto,
} from './dto/loan-application.response.dto';
import {
  InsufficientOrgFundsError,
  LoanApplicationNotFoundError,
  LoanApplicationNotPendingError,
  LoanNotAwaitingDisbursementError,
  LoanVotingNotEnabledError,
  MemberAlreadyHasOutstandingLoanError,
  MemberBlockedFromNewLoansError,
  StaffCannotSubmitLoanApplicationError,
} from './domain/loan-application.errors';

@ApiTags('loan-applications')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('loans')
@Controller({ path: 'organisations/:orgId/loan-applications', version: '1' })
export class LoanApplicationsController {
  constructor(private readonly service: LoanApplicationsService) {}

  @Get()
  @RequiresPermission('read', 'LoanApplication')
  @ApiOkResponse({ type: LoanApplicationListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListLoanApplicationsQueryDto,
  ): Promise<LoanApplicationListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.list(orgId, this.callerOf(tenant, user), {
      page,
      pageSize,
      status: query.status,
      awaitingMyVote: query.awaitingMyVote,
      q: query.q,
      membershipId: query.membershipId,
      appliedAfter: query.appliedAfter,
      appliedBefore: query.appliedBefore,
    });
    return { data: items, page, pageSize, total };
  }

  @Get(':id')
  @RequiresPermission('read', 'LoanApplication')
  @ApiOkResponse({ type: LoanApplicationDetailResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<LoanApplicationDetailResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.get(orgId, this.callerOf(tenant, user), id));
  }

  @Post()
  @PreferMembershipContext()
  @RequiresPermission('create', 'LoanApplication')
  @Audited('loan_application.submit', 'LoanApplication')
  @ApiCreatedResponse({ type: LoanApplicationSummaryResponseDto })
  async create(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateLoanApplicationDto,
  ): Promise<LoanApplicationSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.create(orgId, this.callerOf(tenant, user), dto));
  }

  @Post(':id/comments')
  @RequiresPermission('read', 'LoanApplication')
  @Audited('loan_application.comment', 'LoanApplication')
  @ApiCreatedResponse({ type: LoanApplicationCommentResponseDto })
  async addComment(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddLoanCommentDto,
  ): Promise<LoanApplicationCommentResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.addComment(orgId, this.callerOf(tenant, user), id, dto.body));
  }

  @Post(':id/approve')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'LoanApplication')
  @Audited('loan_application.approve', 'LoanApplication')
  @ApiOkResponse({ type: LoanApplicationSummaryResponseDto })
  async approve(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ApproveLoanApplicationDto,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<LoanApplicationSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.approve(orgId, this.callerOf(tenant, user), id, idempotencyKey, dto.decisionReason));
  }

  @Post(':id/vote')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('vote', 'LoanApplication')
  @Audited('loan_application.vote', 'LoanApplication')
  @ApiOkResponse({ type: LoanApplicationSummaryResponseDto })
  async vote(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CastLoanVoteDto,
  ): Promise<LoanApplicationSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() =>
      this.service.castVote(orgId, this.callerOf(tenant, user), id, dto.decision, dto.note ?? null),
    );
  }

  @Post(':id/disburse')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'LoanApplication')
  @Audited('loan_application.disburse', 'LoanApplication')
  @ApiOkResponse({ type: LoanApplicationSummaryResponseDto })
  async disburse(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<LoanApplicationSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.disburse(orgId, this.callerOf(tenant, user), id, idempotencyKey));
  }

  @Post(':id/reject')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'LoanApplication')
  @Audited('loan_application.reject', 'LoanApplication')
  @ApiOkResponse({ type: LoanApplicationSummaryResponseDto })
  async reject(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectLoanApplicationDto,
  ): Promise<LoanApplicationSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.reject(orgId, this.callerOf(tenant, user), id, dto.decisionReason));
  }

  private callerOf(tenant: TenantRequestContext, user: AuthenticatedUser) {
    return { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey };
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof LoanApplicationNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof LoanApplicationNotPendingError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof MemberAlreadyHasOutstandingLoanError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof InsufficientOrgFundsError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof LoanVotingNotEnabledError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof LoanNotAwaitingDisbursementError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof StaffCannotSubmitLoanApplicationError) throw new ForbiddenException(err.message, { cause: err });
      if (err instanceof MemberBlockedFromNewLoansError) throw new ForbiddenException(err.message, { cause: err });
      throw err;
    }
  }
}
