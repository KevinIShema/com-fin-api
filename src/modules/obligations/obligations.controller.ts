import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  ForbiddenException,
  ConflictException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import { IdempotencyKey } from '../../common/http/decorators/idempotency-key.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { ObligationsService } from './obligations.service';
import {
  ListObligationsQueryDto,
  MarkOverdueResponseDto,
  ObligationListResponseDto,
  ObligationResponseDto,
  RunLoanEnforcementResponseDto,
} from './dto/obligation.dto';

@ApiTags('obligations')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/obligations', version: '1' })
export class ObligationsController {
  constructor(private readonly service: ObligationsService) {}

  @Get()
  @RequiresPermission('read', 'MemberObligation')
  @ApiOkResponse({ type: ObligationListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListObligationsQueryDto,
  ): Promise<ObligationListResponseDto> {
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

  @Post('mark-overdue')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'MemberObligation')
  @ApiOkResponse({ type: MarkOverdueResponseDto })
  async markOverdue(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<MarkOverdueResponseDto> {
    assertOrgMatch(orgId, tenant);
    if (tenant.roleKey === 'member') {
      throw new ForbiddenException('Members cannot run overdue marking.');
    }
    return this.service.markOverdue(orgId);
  }

  @Post('run-loan-enforcement')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'MemberObligation')
  @Audited('obligation.run_loan_enforcement', 'MemberObligation')
  @ApiOkResponse({ type: RunLoanEnforcementResponseDto })
  async runLoanEnforcement(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<RunLoanEnforcementResponseDto> {
    assertOrgMatch(orgId, tenant);
    if (tenant.roleKey === 'member') {
      throw new ForbiddenException('Members cannot run loan enforcement.');
    }
    return this.service.runLoanOverdueEnforcement(orgId);
  }

  @Get(':id')
  @RequiresPermission('read', 'MemberObligation')
  @ApiOkResponse({ type: ObligationResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ObligationResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.get(orgId, this.callerOf(tenant, user), id));
  }

  @Post(':id/waive')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'MemberObligation')
  @Audited('obligation.waive', 'MemberObligation')
  @ApiOkResponse({ type: ObligationResponseDto })
  async waive(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ObligationResponseDto> {
    assertOrgMatch(orgId, tenant);
    if (tenant.roleKey === 'member') {
      throw new ForbiddenException('Members cannot waive obligations.');
    }
    return this.runOrThrow(() => this.service.waive(orgId, this.callerOf(tenant, user), id));
  }

  @Post(':id/unwaive')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'MemberObligation')
  @Audited('obligation.unwaive', 'MemberObligation')
  @ApiOkResponse({ type: ObligationResponseDto })
  async unwaive(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ObligationResponseDto> {
    assertOrgMatch(orgId, tenant);
    if (tenant.roleKey === 'member') {
      throw new ForbiddenException('Members cannot unwaive obligations.');
    }
    return this.runOrThrow(() => this.service.unwaive(orgId, this.callerOf(tenant, user), id));
  }

  @Post(':id/collect')
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('update', 'MemberObligation')
  @Audited('obligation.collect', 'MemberObligation')
  @ApiOkResponse({ type: ObligationResponseDto })
  async collect(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @IdempotencyKey() idempotencyKey: string,
  ): Promise<ObligationResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.collect(orgId, this.callerOf(tenant, user), id, idempotencyKey));
  }

  private callerOf(tenant: TenantRequestContext, user: AuthenticatedUser) {
    return { userId: user.id, membershipId: tenant.membershipId, roleKey: tenant.roleKey };
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof NotFoundException) throw err;
      if (err instanceof ConflictException) throw err;
      if ((err as { status?: number }).status === 404) throw new NotFoundException((err as Error).message);
      throw err;
    }
  }
}
