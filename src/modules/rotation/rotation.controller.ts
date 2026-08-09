import { Body, ConflictException, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { IdempotencyKey } from '../../common/http/decorators/idempotency-key.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { ContributionScheduleResponseDto } from '../contribution-schedules/dto/contribution-schedule.response.dto';
import { ContributionScheduleNotFoundError } from '../contribution-schedules/domain/contribution-schedule.errors';
import {
  EmptyRotationQueueError,
  InsufficientRotationPoolError,
  RotationEntryNotFoundError,
  RotationEntryNotPendingError,
} from './domain/rotation.errors';
import {
  ListRotationQueueQueryDto,
  PauseRotationScheduleDto,
  ReplaceRotationEntryDto,
  SkipRotationEntryDto,
} from './dto/rotation.dto';
import { RotationQueueEntryResponseDto, RotationQueueListResponseDto } from './dto/rotation.response.dto';
import { RotationService } from './rotation.service';

@ApiTags('rotation')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('rotation_queue')
@Controller({ path: 'organisations/:orgId', version: '1' })
export class RotationController {
  constructor(private readonly rotationService: RotationService) {}

  @Get('rotation-queue')
  @RequiresPermission('read', 'RotationQueue')
  @ApiOkResponse({ type: RotationQueueListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListRotationQueueQueryDto,
  ): Promise<RotationQueueListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.rotationService.list(orgId, { page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Post('rotation-queue/advance')
  @RequiresPermission('update', 'RotationQueue')
  @Audited('rotation_queue.advance', 'RotationQueue')
  @ApiOkResponse({ type: RotationQueueEntryResponseDto })
  async advance(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<RotationQueueEntryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.rotationService.advance(orgId, user.id, idempotencyKey));
  }

  @Post('rotation-queue/skip')
  @RequiresPermission('update', 'RotationQueue')
  @Audited('rotation_queue.skip', 'RotationQueue')
  @ApiOkResponse({ type: RotationQueueEntryResponseDto })
  async skip(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: SkipRotationEntryDto,
  ): Promise<RotationQueueEntryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.rotationService.skip(orgId, user.id, dto.entryId, dto.reason));
  }

  @Post('rotation-queue/replace')
  @RequiresPermission('update', 'RotationQueue')
  @Audited('rotation_queue.replace', 'RotationQueue')
  @ApiOkResponse({ type: RotationQueueEntryResponseDto })
  async replace(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: ReplaceRotationEntryDto,
  ): Promise<RotationQueueEntryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() =>
      this.rotationService.replace(orgId, user.id, dto.entryId, dto.replacementMembershipId),
    );
  }

  @Post('rotation-schedule/pause')
  @RequiresPermission('update', 'RotationQueue')
  @Audited('rotation_queue.pause', 'RotationQueue')
  @ApiOkResponse({ type: ContributionScheduleResponseDto })
  async pauseSchedule(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: PauseRotationScheduleDto,
  ): Promise<ContributionScheduleResponseDto> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.rotationService.pauseSchedule(orgId, user.id, dto.contributionScheduleId, dto.reason);
    } catch (err) {
      if (err instanceof ContributionScheduleNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof RotationEntryNotFoundError || err instanceof ContributionScheduleNotFoundError) {
        throw new NotFoundException(err.message, { cause: err });
      }
      if (err instanceof EmptyRotationQueueError || err instanceof InsufficientRotationPoolError) {
        throw new ConflictException(err.message, { cause: err });
      }
      if (err instanceof RotationEntryNotPendingError) {
        throw new ConflictException(err.message, { cause: err });
      }
      throw err;
    }
  }
}
