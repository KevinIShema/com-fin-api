import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { GroupsService } from './groups.service';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { ListGroupsQueryDto } from './dto/list-groups.query.dto';
import { GroupListResponseDto, GroupResponseDto } from './dto/group.response.dto';
import { GroupNotFoundError } from './domain/group.errors';

@ApiTags('groups')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/groups', version: '1' })
export class GroupsController {
  constructor(private readonly service: GroupsService) {}

  @Get()
  @RequiresPermission('read', 'Group')
  @ApiOkResponse({ type: GroupListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListGroupsQueryDto,
  ): Promise<GroupListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.list(orgId, { page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Post()
  @RequiresPermission('create', 'Group')
  @Audited('group.create', 'Group')
  @ApiCreatedResponse({ type: GroupResponseDto })
  async create(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateGroupDto,
  ): Promise<GroupResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.service.create(orgId, dto);
  }

  @Get(':groupId')
  @RequiresPermission('read', 'Group')
  @ApiOkResponse({ type: GroupResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
  ): Promise<GroupResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.getOrThrow(orgId, groupId);
  }

  @Patch(':groupId')
  @RequiresPermission('update', 'Group')
  @Audited('group.update', 'Group')
  @ApiOkResponse({ type: GroupResponseDto })
  async update(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('groupId', ParseUUIDPipe) groupId: string,
    @Body() dto: UpdateGroupDto,
  ): Promise<GroupResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.service.update(orgId, groupId, dto);
    } catch (err) {
      if (err instanceof GroupNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  private async getOrThrow(orgId: string, groupId: string): Promise<GroupResponseDto> {
    try {
      return await this.service.get(orgId, groupId);
    } catch (err) {
      if (err instanceof GroupNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
