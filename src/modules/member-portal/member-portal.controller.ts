import { Controller, Get, Param, ParseUUIDPipe, Post, Body, Query, NotFoundException } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { PreferMembershipContext } from '../../common/tenancy/decorators/prefer-membership-context.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { MemberDashboardService } from './member-dashboard.service';
import { MemberSavingsService } from './member-savings.service';
import { MemberAttendanceService } from './member-attendance.service';
import { assertMemberCaller } from './member-memberships.service';
import { MemberDashboardResponseDto } from './dto/member-dashboard.response.dto';
import {
  MemberSavingsSummaryResponseDto,
  MemberContributionResponseDto,
  MemberScheduleResponseDto,
  MemberMissedContributionResponseDto,
  MemberStatementExportResponseDto,
} from './dto/member-savings.response.dto';
import { MemberAttendanceSummaryResponseDto } from './dto/member-attendance.response.dto';
import { MemberContributionHistoryQueryDto, MemberExportStatementDto } from './dto/member-query.dto';
import {
  MemberClaimContributionDto,
  MemberPaymentMethodsResponseDto,
} from './dto/member-contribution-claim.dto';
import { MemberContributionsService } from './member-contributions.service';
import { PendingContributionResponseDto } from '../pending-contributions/dto/pending-contribution.response.dto';
import { IdempotencyKey } from '../../common/http/decorators/idempotency-key.decorator';
import { MemberLoansService } from './member-loans.service';
import { MemberLoanSummaryResponseDto } from './dto/member-loans.response.dto';
import { ObligationResponseDto } from '../obligations/dto/obligation.dto';
import { LoanEligibilityResponseDto, LoanApplicationDetailResponseDto } from '../loan-applications/dto/loan-application.response.dto';
import { AddLoanCommentDto } from '../loan-applications/dto/add-loan-comment.dto';
import { LoanApplicationNotFoundError } from '../loan-applications/domain/loan-application.errors';
import { Audited } from '../../common/audit/decorators/audited.decorator';

@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@PreferMembershipContext()
@Controller({ path: 'organisations/:orgId', version: '1' })
export class MemberDashboardController {
  constructor(private readonly dashboardService: MemberDashboardService) {}

  @Get('dashboard')
  @RequiresPermission('read', 'Organisation')
  @ApiOkResponse({ type: MemberDashboardResponseDto })
  async getDashboard(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<MemberDashboardResponseDto> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.dashboardService.getSnapshot(orgId, tenant);
  }
}

@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('savings')
@PreferMembershipContext()
@Controller({ path: 'organisations/:orgId/savings', version: '1' })
export class MemberSavingsController {
  constructor(
    private readonly savingsService: MemberSavingsService,
    private readonly contributionsService: MemberContributionsService,
  ) {}

  @Get('summary')
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: MemberSavingsSummaryResponseDto })
  async getSummary(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.savingsService.getSummary(orgId, tenant.membershipId);
  }

  @Get('contributions')
  @RequiresPermission('read', 'Transaction')
  @ApiOkResponse({ type: [MemberContributionResponseDto] })
  async getContributions(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: MemberContributionHistoryQueryDto,
  ) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.savingsService.getContributionHistory(orgId, tenant.membershipId, query.limit ?? 20);
  }

  @Get('schedule')
  @RequiresPermission('read', 'ContributionSchedule')
  @ApiOkResponse({ type: [MemberScheduleResponseDto] })
  async getSchedule(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.savingsService.getSchedule(orgId);
  }

  @Get('missed')
  @RequiresPermission('read', 'ContributionSchedule')
  @ApiOkResponse({ type: [MemberMissedContributionResponseDto] })
  async getMissed(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.savingsService.getMissedContributions(orgId, tenant.membershipId);
  }

  @Post('statement')
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: MemberStatementExportResponseDto })
  async exportStatement(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: MemberExportStatementDto,
  ) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.savingsService.exportStatement(orgId, tenant, dto.periodStart, dto.periodEnd);
  }

  @Get('payment-methods')
  @RequiresPermission('read', 'PaymentClaim')
  @ApiOkResponse({ type: MemberPaymentMethodsResponseDto })
  async getPaymentMethods(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.contributionsService.getPaymentMethods();
  }

  @Post('contributions/claim')
  @RequiresPermission('create', 'PaymentClaim')
  @ApiOkResponse({ type: PendingContributionResponseDto })
  async claimContribution(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: MemberClaimContributionDto,
    @IdempotencyKey() idempotencyKey: string,
  ) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.contributionsService.claim(orgId, tenant, user.id, dto, idempotencyKey);
  }

  @Get('contributions/claims/:claimId')
  @RequiresPermission('read', 'PaymentClaim')
  @ApiOkResponse({ type: PendingContributionResponseDto })
  async getContributionClaim(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('claimId', ParseUUIDPipe) claimId: string,
  ) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.contributionsService.getClaim(orgId, tenant, user.id, claimId);
  }
}

@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('meetings')
@PreferMembershipContext()
@Controller({ path: 'organisations/:orgId/attendance', version: '1' })
export class MemberAttendanceController {
  constructor(private readonly attendanceService: MemberAttendanceService) {}

  @Get('summary')
  @RequiresPermission('read', 'Attendance')
  @ApiOkResponse({ type: MemberAttendanceSummaryResponseDto })
  async getSummary(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.attendanceService.getSummary(orgId, tenant.membershipId);
  }
}

@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('loans')
@PreferMembershipContext()
@Controller({ path: 'organisations/:orgId/loans', version: '1' })
export class MemberLoansController {
  constructor(private readonly loansService: MemberLoansService) {}

  @Get('summary')
  @RequiresPermission('read', 'LoanApplication')
  @ApiOkResponse({ type: MemberLoanSummaryResponseDto })
  async getSummary(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.loansService.getSummary(orgId, tenant.membershipId);
  }

  @Get('schedule')
  @RequiresPermission('read', 'MemberObligation')
  @ApiOkResponse({ type: [ObligationResponseDto] })
  async getSchedule(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.loansService.getSchedule(orgId, tenant.membershipId);
  }

  @Get('eligibility')
  @RequiresPermission('read', 'LoanApplication')
  @ApiOkResponse({ type: LoanEligibilityResponseDto })
  async getEligibility(@CurrentOrg() tenant: TenantRequestContext, @Param('orgId', ParseUUIDPipe) orgId: string) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.loansService.getEligibility(orgId, tenant.membershipId);
  }

  @Get('applications/:id')
  @RequiresPermission('read', 'LoanApplication')
  @ApiOkResponse({ type: LoanApplicationDetailResponseDto })
  async getApplication(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    try {
      return await this.loansService.getApplication(orgId, tenant, user.id, id);
    } catch (err) {
      if (err instanceof LoanApplicationNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Post('applications/:id/comments')
  @RequiresPermission('read', 'LoanApplication')
  @Audited('loan_application.comment', 'LoanApplication')
  @ApiCreatedResponse({ type: LoanApplicationDetailResponseDto })
  async addComment(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: AddLoanCommentDto,
  ) {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    try {
      return await this.loansService.addComment(orgId, tenant, user.id, id, dto.body);
    } catch (err) {
      if (err instanceof LoanApplicationNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
