import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { ContributionSchedulesService } from './contribution-schedules.service';
import { CreateContributionScheduleDto } from './dto/create-contribution-schedule.dto';
import { UpdateContributionScheduleDto } from './dto/update-contribution-schedule.dto';
import { ListContributionSchedulesQueryDto } from './dto/list-contribution-schedules.query.dto';
import { ContributionScheduleListResponseDto, ContributionScheduleResponseDto } from './dto/contribution-schedule.response.dto';
import { ContributionScheduleNotFoundError } from './domain/contribution-schedule.errors';

@ApiTags('contribution-schedules')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('savings')
@Controller({ path: 'organisations/:orgId/contribution-schedules', version: '1' })
export class ContributionSchedulesController {
  constructor(private readonly service: ContributionSchedulesService) {}

  @Get()
  @RequiresPermission('read', 'ContributionSchedule')
  @ApiOkResponse({ type: ContributionScheduleListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListContributionSchedulesQueryDto,
  ): Promise<ContributionScheduleListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.list(orgId, { groupId: query.groupId, page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Post()
  @RequiresPermission('create', 'ContributionSchedule')
  @Audited('contribution_schedule.create', 'ContributionSchedule')
  @ApiCreatedResponse({ type: ContributionScheduleResponseDto })
  async create(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateContributionScheduleDto,
  ): Promise<ContributionScheduleResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.service.create(orgId, dto);
  }

  @Get(':scheduleId')
  @RequiresPermission('read', 'ContributionSchedule')
  @ApiOkResponse({ type: ContributionScheduleResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('scheduleId', ParseUUIDPipe) scheduleId: string,
  ): Promise<ContributionScheduleResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.service.get(orgId, scheduleId);
    } catch (err) {
      if (err instanceof ContributionScheduleNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Patch(':scheduleId')
  @RequiresPermission('update', 'ContributionSchedule')
  @Audited('contribution_schedule.update', 'ContributionSchedule')
  @ApiOkResponse({ type: ContributionScheduleResponseDto })
  async update(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('scheduleId', ParseUUIDPipe) scheduleId: string,
    @Body() dto: UpdateContributionScheduleDto,
  ): Promise<ContributionScheduleResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.service.update(orgId, scheduleId, dto);
    } catch (err) {
      if (err instanceof ContributionScheduleNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
