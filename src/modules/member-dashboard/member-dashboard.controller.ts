import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { MemberDashboardService } from './member-dashboard.service';
import { DashboardSnapshotResponseDto } from './dto/dashboard-snapshot.response.dto';

/**
 * Member-scoped aggregate, distinct from the Admin/Platform dashboard
 * endpoints — a regular member can't call those (they compose org-wide data
 * a member has no permission to read). Composed entirely from existing
 * services; not a new source of truth for anything.
 */
@ApiTags('member-dashboard')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/dashboard', version: '1' })
export class MemberDashboardController {
  constructor(private readonly service: MemberDashboardService) {}

  @Get()
  @RequiresPermission('read', 'Membership')
  @ApiOkResponse({ type: DashboardSnapshotResponseDto })
  async getSnapshot(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<DashboardSnapshotResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.service.getSnapshot(orgId, tenant.membershipId);
  }
}
