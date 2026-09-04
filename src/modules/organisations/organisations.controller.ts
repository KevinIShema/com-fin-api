import { Body, ConflictException, Controller, ForbiddenException, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import { RequiresPlatformRole } from '../../common/rbac/decorators/requires-platform-role.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { AuditLogRepository } from '../../common/audit/audit-log.repository';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { PlatformBypassPrismaService } from '../../common/prisma/platform-bypass-prisma.service';
import { OrganisationStaffRepository } from '../memberships/repositories/organisation-staff.repository';
import { MembershipSummaryResponseDto } from '../memberships/dto/membership.response.dto';
import { OrganisationsService } from './organisations.service';
import { OrganisationLifecycleService } from './organisation-lifecycle.service';
import { OrganisationModuleRepository } from './repositories/organisation-module.repository';
import { ListOrganisationsQueryDto } from './dto/list-organisations.query.dto';
import { RegisterOrganisationDto } from './dto/register-organisation.dto';
import { UpdateOrganisationDto } from './dto/update-organisation.dto';
import { UpdateTenantLimitsDto } from './dto/update-tenant-limits.dto';
import { RejectOrganisationDto } from './dto/reject-organisation.dto';
import { SuspendOrganisationDto } from './dto/suspend-organisation.dto';
import { ToggleModuleDto } from './dto/toggle-module.dto';
import { UpdateStaffStatusDto } from './dto/update-staff-status.dto';
import {
  OrganisationListResponseDto,
  OrganisationResponseDto,
  RegisterOrganisationResponseDto,
} from './dto/organisation.response.dto';
import { OrganisationModuleResponseDto } from './dto/organisation-module.response.dto';
import { InvalidOrganisationTransitionError, OrganisationAccessDeniedError, OrganisationNotFoundError } from './domain/organisation.errors';
import { MembershipNotFoundError } from '../memberships/domain/membership.errors';

@ApiTags('organisations')
@ApiBearerAuth('access-token')
@Controller({ path: 'organisations', version: '1' })
export class OrganisationsController {
  constructor(
    private readonly organisationsService: OrganisationsService,
    private readonly lifecycleService: OrganisationLifecycleService,
    private readonly moduleRepository: OrganisationModuleRepository,
    private readonly auditLogRepository: AuditLogRepository,
    private readonly platformBypass: PlatformBypassPrismaService,
    private readonly organisationStaffRepository: OrganisationStaffRepository,
  ) {}

  @Get()
  @RequiresPlatformRole()
  @SkipOrgContext()
  @ApiOkResponse({ type: OrganisationListResponseDto })
  async list(@Query() query: ListOrganisationsQueryDto): Promise<OrganisationListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.organisationsService.list({
      status: query.status,
      groupType: query.groupType,
      district: query.district,
      q: query.q,
      page,
      pageSize,
    });
    return { data: items, page, pageSize, total };
  }

  @Post()
  @RequiresPlatformRole()
  @SkipOrgContext()
  @ApiCreatedResponse({ type: RegisterOrganisationResponseDto })
  async register(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: RegisterOrganisationDto,
  ): Promise<RegisterOrganisationResponseDto> {
    const result = await this.organisationsService.register(dto);
    await this.auditLogRepository.writeAsPlatformIntoOrgChain(result.organisation.id, {
      actorUserId: user.id,
      action: 'organisation.registered',
      subjectType: 'Organisation',
      subjectId: result.organisation.id,
      metadata: { hasFoundingAdmin: Boolean(dto.initialAdmin) },
    });
    return {
      ...result.organisation,
      foundingAdminTemporaryPassword: result.foundingAdminTemporaryPassword,
      inviteLink: result.inviteLink,
      invitationEmail: result.invitationEmail,
    };
  }

  @Get(':orgId')
  @SkipOrgContext()
  @ApiOkResponse({ type: OrganisationResponseDto })
  async get(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrganisationResponseDto> {
    try {
      return await this.organisationsService.getForCaller(orgId, {
        platformRole: user.platformRole,
        memberships: user.memberships,
        staffOrgs: user.staffOrgs,
      });
    } catch (err) {
      if (err instanceof OrganisationAccessDeniedError) throw new ForbiddenException(err.message, { cause: err });
      if (err instanceof OrganisationNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Patch(':orgId')
  @RequiresPermission('update', 'Organisation')
  @Audited('organisation.update', 'Organisation')
  @ApiOkResponse({ type: OrganisationResponseDto })
  async update(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: UpdateOrganisationDto,
  ): Promise<OrganisationResponseDto> {
    assertOrgMatch(orgId, tenant);
    const { notifyMembers, ...fields } = dto;
    return this.organisationsService.update(orgId, fields, { notifyMembers });
  }

  @Post(':orgId/approve')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OrganisationResponseDto })
  async approve(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrganisationResponseDto> {
    return this.runTransition(() => this.lifecycleService.approve(orgId, user.id));
  }

  @Post(':orgId/reject')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OrganisationResponseDto })
  async reject(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: RejectOrganisationDto,
  ): Promise<OrganisationResponseDto> {
    return this.runTransition(() => this.lifecycleService.reject(orgId, user.id, dto.reason));
  }

  @Post(':orgId/suspend')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OrganisationResponseDto })
  async suspend(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: SuspendOrganisationDto,
  ): Promise<OrganisationResponseDto> {
    return this.runTransition(() => this.lifecycleService.suspend(orgId, user.id, dto.reason));
  }

  @Post(':orgId/reactivate')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OrganisationResponseDto })
  async reactivate(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrganisationResponseDto> {
    return this.runTransition(() => this.lifecycleService.reactivate(orgId, user.id));
  }

  @Post(':orgId/archive')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OrganisationResponseDto })
  async archive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrganisationResponseDto> {
    return this.runTransition(() => this.lifecycleService.archive(orgId, user.id));
  }

  @Post(':orgId/unarchive')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: OrganisationResponseDto })
  async unarchive(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrganisationResponseDto> {
    return this.runTransition(() => this.lifecycleService.unarchive(orgId, user.id));
  }

  @Patch(':orgId/limits')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @ApiOkResponse({ type: OrganisationResponseDto })
  async updateTenantLimits(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: UpdateTenantLimitsDto,
  ): Promise<OrganisationResponseDto> {
    const result = await this.organisationsService.updateTenantLimits(orgId, dto);
    await this.auditLogRepository.writeAsPlatformIntoOrgChain(orgId, {
      actorUserId: user.id,
      action: 'organisation.tenant_limits_updated',
      subjectType: 'Organisation',
      subjectId: orgId,
      metadata: { maxMembers: dto.maxMembers, maxMonthlyVolume: dto.maxMonthlyVolume },
    });
    return result;
  }

  @Get(':orgId/modules')
  @SkipOrgContext()
  @ApiOkResponse({ type: [OrganisationModuleResponseDto] })
  async listModules(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrganisationModuleResponseDto[]> {
    try {
      return await this.organisationsService.listModulesForCaller(orgId, {
        platformRole: user.platformRole,
        memberships: user.memberships,
        staffOrgs: user.staffOrgs,
      });
    } catch (err) {
      if (err instanceof OrganisationAccessDeniedError) throw new ForbiddenException(err.message, { cause: err });
      throw err;
    }
  }

  @Patch(':orgId/modules/:moduleKey')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @ApiOkResponse({ type: OrganisationModuleResponseDto })
  async toggleModule(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('moduleKey') moduleKey: string,
    @Body() dto: ToggleModuleDto,
  ): Promise<OrganisationModuleResponseDto> {
    const result = await this.moduleRepository.toggle(orgId, moduleKey, dto.enabled, user.id);
    await this.auditLogRepository.writeAsPlatformIntoOrgChain(orgId, {
      actorUserId: user.id,
      action: dto.enabled ? 'organisation_module.enabled' : 'organisation_module.disabled',
      subjectType: 'OrganisationModule',
      subjectId: result.id,
      metadata: { moduleKey },
    });
    return result;
  }

  // Platform-side staff visibility/intervention — deliberately separate from
  // MembershipsController's org-scoped staff endpoints (which require the
  // caller to already hold a seat in that org). A platform operator has
  // neither a Membership nor an OrganisationStaff row anywhere, so they can
  // only ever reach staff data by crossing the tenant boundary on the
  // platform_bypass connection — same pattern as MembershipsService.transfer().
  @Get(':orgId/staff')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @ApiOkResponse({ type: [MembershipSummaryResponseDto] })
  async listStaff(@Param('orgId', ParseUUIDPipe) orgId: string): Promise<MembershipSummaryResponseDto[]> {
    return this.organisationStaffRepository.listForOrg(this.platformBypass, orgId, {});
  }

  @Patch(':orgId/staff/:staffId/status')
  @RequiresPlatformRole()
  @SkipOrgContext()
  @ApiOkResponse({ type: MembershipSummaryResponseDto })
  async updateStaffStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('staffId', ParseUUIDPipe) staffId: string,
    @Body() dto: UpdateStaffStatusDto,
  ): Promise<MembershipSummaryResponseDto> {
    const existing = await this.organisationStaffRepository.findById(this.platformBypass, orgId, staffId);
    if (!existing) throw new NotFoundException(new MembershipNotFoundError().message);

    const updated = await this.organisationStaffRepository.updateStatus(this.platformBypass, staffId, dto.status);
    await this.auditLogRepository.writeAsPlatformIntoOrgChain(orgId, {
      actorUserId: user.id,
      action: dto.status === 'suspended' ? 'organisation_staff.suspended_by_platform' : 'organisation_staff.reactivated_by_platform',
      subjectType: 'OrganisationStaff',
      subjectId: staffId,
      metadata: { reason: dto.reason },
    });
    return updated;
  }

  private async runTransition(fn: () => Promise<OrganisationResponseDto>): Promise<OrganisationResponseDto> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof OrganisationNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof InvalidOrganisationTransitionError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }
}
