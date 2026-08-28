import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Patch, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { MemberMessagesService } from './member-messages.service';
import { ReplyMemberMessageDto } from './dto/reply-member-message.dto';
import { UpdateMemberMessageStatusDto } from './dto/update-member-message-status.dto';
import { ListMemberMessagesQueryDto } from './dto/list-member-messages.query.dto';
import { MemberMessageListResponseDto, MemberMessageResponseDto } from './dto/member-message.response.dto';
import { MemberMessageNotFoundError } from './domain/member-message.errors';

@ApiTags('member-messages')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/member-messages', version: '1' })
export class MemberMessagesController {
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
  @RequiresPermission('read', 'MemberMessage')
  @ApiOkResponse({ type: MemberMessageResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<MemberMessageResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.get(orgId, this.callerOf(tenant, user), id));
  }

  @Post(':id/replies')
  @RequiresPermission('update', 'MemberMessage')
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
    return this.runOrThrow(() => this.service.replyAsStaff(orgId, this.callerOf(tenant, user), id, dto.message));
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'MemberMessage')
  @Audited('member_message.status_update', 'MemberMessage')
  @ApiOkResponse({ type: MemberMessageResponseDto })
  async updateStatus(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateMemberMessageStatusDto,
  ): Promise<MemberMessageResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.updateStatus(orgId, this.callerOf(tenant, user), id, dto.status));
  }

  private callerOf(tenant: TenantRequestContext, user: AuthenticatedUser) {
    return { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey };
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof MemberMessageNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
