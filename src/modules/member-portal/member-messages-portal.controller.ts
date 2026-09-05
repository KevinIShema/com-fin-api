import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { PreferMembershipContext } from '../../common/tenancy/decorators/prefer-membership-context.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { assertMemberCaller } from './member-memberships.service';
import { MemberMessagesService } from '../member-messages/member-messages.service';
import { CreateMemberMessageDto } from '../member-messages/dto/create-member-message.dto';
import { ReplyMemberMessageDto } from '../member-messages/dto/reply-member-message.dto';
import { ListMemberMessagesQueryDto } from '../member-messages/dto/list-member-messages.query.dto';
import { MemberMessageListResponseDto, MemberMessageResponseDto } from '../member-messages/dto/member-message.response.dto';
import { MemberMessageNotFoundError } from '../member-messages/domain/member-message.errors';

/**
 * Member-facing surface of the member-messages feature — same underlying
 * MemberMessagesService/table as the admin-facing MemberMessagesController
 * in ../member-messages, scoped to the caller's own membership. Kept as its
 * own file, mirroring member-invites.controller.ts, rather than folded into
 * member-portal.controller.ts.
 */
@ApiTags('member-portal')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@PreferMembershipContext()
@Controller({ path: 'organisations/:orgId/messages', version: '1' })
export class MemberMessagesPortalController {
  constructor(private readonly service: MemberMessagesService) {}

  @Get()
  @RequiresPermission('read', 'MemberMessage')
  @ApiOkResponse({ type: MemberMessageListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListMemberMessagesQueryDto,
  ): Promise<MemberMessageListResponseDto> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.list(
      orgId,
      { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey },
      { page, pageSize, status: query.status },
    );
    return { data: items, page, pageSize, total };
  }

  @Get(':id')
  @RequiresPermission('read', 'MemberMessage')
  @ApiOkResponse({ type: MemberMessageResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MemberMessageResponseDto> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    try {
      return await this.service.get(orgId, { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey }, id);
    } catch (err) {
      if (err instanceof MemberMessageNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Post()
  @RequiresPermission('create', 'MemberMessage')
  @Audited('member_message.create', 'MemberMessage')
  @ApiCreatedResponse({ type: MemberMessageResponseDto })
  async create(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateMemberMessageDto,
  ): Promise<MemberMessageResponseDto> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    return this.service.create(orgId, { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey }, dto);
  }

  @Post(':id/replies')
  @RequiresPermission('create', 'MemberMessage')
  @Audited('member_message.reply', 'MemberMessage')
  @ApiCreatedResponse({ type: MemberMessageResponseDto })
  async reply(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyMemberMessageDto,
  ): Promise<MemberMessageResponseDto> {
    assertOrgMatch(orgId, tenant);
    assertMemberCaller(tenant);
    try {
      return await this.service.replyAsMember(orgId, { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey }, id, dto.message);
    } catch (err) {
      if (err instanceof MemberMessageNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
