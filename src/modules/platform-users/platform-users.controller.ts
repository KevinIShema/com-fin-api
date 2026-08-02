import { Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPlatformRole } from '../../common/rbac/decorators/requires-platform-role.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import { AuditLogRepository } from '../../common/audit/audit-log.repository';
import type { AuthenticatedUser } from '../../common/auth/jwt-payload.interface';
import { PlatformUsersService } from './platform-users.service';
import { ListUsersQueryDto } from './dto/list-users.query.dto';
import {
  LoginHistoryEntryResponseDto,
  PlatformUserListResponseDto,
  PlatformUserResponseDto,
  UserMembershipSummaryResponseDto,
} from './dto/platform-user.response.dto';
import { PlatformUserNotFoundError } from './domain/platform-user.errors';

@ApiTags('platform-users')
@ApiBearerAuth('access-token')
@RequiresPlatformRole()
@SkipOrgContext()
@Controller({ path: 'platform/users', version: '1' })
export class PlatformUsersController {
  constructor(
    private readonly platformUsersService: PlatformUsersService,
    private readonly auditLogRepository: AuditLogRepository,
  ) {}

  @Get()
  @ApiOkResponse({ type: PlatformUserListResponseDto })
  async list(@Query() query: ListUsersQueryDto): Promise<PlatformUserListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.platformUsersService.list({ status: query.status, q: query.q, page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Get(':userId')
  @ApiOkResponse({ type: PlatformUserResponseDto })
  get(@Param('userId', ParseUUIDPipe) userId: string): Promise<PlatformUserResponseDto> {
    return this.runOrThrow(() => this.platformUsersService.get(userId));
  }

  @Post(':userId/suspend')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: PlatformUserResponseDto })
  async suspend(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<PlatformUserResponseDto> {
    const user = await this.runOrThrow(() => this.platformUsersService.suspend(userId));
    await this.auditLogRepository.writePlatformScoped({
      actorUserId: actor.id,
      action: 'user.suspended',
      subjectType: 'User',
      subjectId: userId,
      metadata: null,
    });
    return user;
  }

  @Post(':userId/reactivate')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: PlatformUserResponseDto })
  async reactivate(
    @CurrentUser() actor: AuthenticatedUser,
    @Param('userId', ParseUUIDPipe) userId: string,
  ): Promise<PlatformUserResponseDto> {
    const user = await this.runOrThrow(() => this.platformUsersService.reactivate(userId));
    await this.auditLogRepository.writePlatformScoped({
      actorUserId: actor.id,
      action: 'user.reactivated',
      subjectType: 'User',
      subjectId: userId,
      metadata: null,
    });
    return user;
  }

  @Get(':userId/memberships')
  @ApiOkResponse({ type: [UserMembershipSummaryResponseDto] })
  listMemberships(@Param('userId', ParseUUIDPipe) userId: string): Promise<UserMembershipSummaryResponseDto[]> {
    return this.runOrThrow(() => this.platformUsersService.listMemberships(userId));
  }

  @Get(':userId/login-history')
  @ApiOkResponse({ type: [LoginHistoryEntryResponseDto] })
  listLoginHistory(@Param('userId', ParseUUIDPipe) userId: string): Promise<LoginHistoryEntryResponseDto[]> {
    return this.runOrThrow(() => this.platformUsersService.listLoginHistory(userId));
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof PlatformUserNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
