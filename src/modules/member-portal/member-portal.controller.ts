import { Controller, ForbiddenException, Get, Param, ParseUUIDPipe, Post, Body, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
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

@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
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
@Controller({ path: 'organisations/:orgId/savings', version: '1' })
export class MemberSavingsController {
  constructor(private readonly savingsService: MemberSavingsService) {}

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
}

@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('meetings')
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
