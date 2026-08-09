import { Body, ConflictException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiCreatedResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { MembershipsService } from './memberships.service';
import { ListMembershipsQueryDto } from './dto/list-memberships.query.dto';
import { RegisterMemberDto } from './dto/register-member.dto';
import { InviteMemberDto } from './dto/invite-member.dto';
import { SuspendMemberDto } from './dto/suspend-member.dto';
import { TransferMemberDto } from './dto/transfer-member.dto';
import { AssignGroupDto } from './dto/assign-group.dto';
import { MemberProfileResponseDto, MembershipListResponseDto, MembershipSummaryResponseDto } from './dto/membership.response.dto';
import {
  InvalidRoleKeyError,
  MemberIdentifierAlreadyInUseError,
  MemberIdentifierNotFoundError,
  MembershipAlreadyExistsError,
  MembershipNotFoundError,
  StaffAlreadyAssignedElsewhereError,
  StaffEmailRequiredError,
} from './domain/membership.errors';

@ApiTags('memberships')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/memberships', version: '1' })
export class MembershipsController {
  constructor(private readonly membershipsService: MembershipsService) {}

  @Get()
  @RequiresPermission('read', 'Membership')
  @ApiOkResponse({ type: MembershipListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListMembershipsQueryDto,
  ): Promise<MembershipListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.membershipsService.list(orgId, {
      status: query.status,
      roleKey: query.roleKey,
      groupId: query.groupId,
      q: query.q,
      page,
      pageSize,
    });
    return { data: items, page, pageSize, total };
  }

  @Get(':membershipId')
  @RequiresPermission('read', 'Membership')
  @ApiOkResponse({ type: MemberProfileResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ): Promise<MemberProfileResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.membershipsService.getProfile(orgId, membershipId);
    } catch (err) {
      if (err instanceof MembershipNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Post()
  @RequiresPermission('create', 'Membership')
  @Audited('membership.register', 'Membership')
  @ApiCreatedResponse({ type: MembershipSummaryResponseDto })
  async register(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: RegisterMemberDto,
  ): Promise<MembershipSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      const result = await this.membershipsService.register(orgId, dto);
      return { ...result.membership, temporaryPassword: result.temporaryPassword };
    } catch (err) {
      if (err instanceof MemberIdentifierAlreadyInUseError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof InvalidRoleKeyError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof StaffEmailRequiredError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  @Post('invite')
  @RequiresPermission('create', 'Membership')
  @Audited('membership.invite', 'Membership')
  @ApiCreatedResponse({ type: MembershipSummaryResponseDto })
  async invite(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: InviteMemberDto,
  ): Promise<MembershipSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.membershipsService.invite(orgId, dto.identifier, dto.roleKey);
    } catch (err) {
      if (err instanceof MemberIdentifierNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof MembershipAlreadyExistsError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof InvalidRoleKeyError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof StaffEmailRequiredError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof StaffAlreadyAssignedElsewhereError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  @Patch(':membershipId/suspend')
  @RequiresPermission('update', 'Membership')
  @Audited('membership.suspend', 'Membership')
  @ApiOkResponse({ type: MembershipSummaryResponseDto })
  async suspend(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() _dto: SuspendMemberDto,
  ): Promise<MembershipSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.updateStatusOrThrow(orgId, membershipId, 'suspended');
  }

  @Patch(':membershipId/reactivate')
  @RequiresPermission('update', 'Membership')
  @Audited('membership.reactivate', 'Membership')
  @ApiOkResponse({ type: MembershipSummaryResponseDto })
  async reactivate(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ): Promise<MembershipSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.updateStatusOrThrow(orgId, membershipId, 'active');
  }

  @Patch(':membershipId/exit')
  @RequiresPermission('update', 'Membership')
  @Audited('membership.exit', 'Membership')
  @ApiOkResponse({ type: MembershipSummaryResponseDto })
  async exit(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
  ): Promise<MembershipSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.updateStatusOrThrow(orgId, membershipId, 'left');
  }

  @Patch(':membershipId/group')
  @RequiresPermission('update', 'Membership')
  @Audited('membership.assign_group', 'Membership')
  @ApiOkResponse({ type: MembershipSummaryResponseDto })
  async assignGroup(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: AssignGroupDto,
  ): Promise<MembershipSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.membershipsService.assignGroup(orgId, membershipId, dto.groupId ?? null);
    } catch (err) {
      if (err instanceof MembershipNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Post(':membershipId/transfer')
  @RequiresPermission('update', 'Membership')
  @Audited('membership.transfer', 'Membership')
  @ApiCreatedResponse({ type: MembershipSummaryResponseDto })
  async transfer(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('membershipId', ParseUUIDPipe) membershipId: string,
    @Body() dto: TransferMemberDto,
  ): Promise<MembershipSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.membershipsService.transfer(orgId, membershipId, dto.toOrgId, dto.roleKey);
    } catch (err) {
      if (err instanceof MembershipNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof InvalidRoleKeyError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof StaffAlreadyAssignedElsewhereError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  private async updateStatusOrThrow(
    orgId: string,
    membershipId: string,
    status: 'active' | 'suspended' | 'left',
  ): Promise<MembershipSummaryResponseDto> {
    try {
      return await this.membershipsService.setStatus(orgId, membershipId, status);
    } catch (err) {
      if (err instanceof MembershipNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
