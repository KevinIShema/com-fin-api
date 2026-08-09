import { Controller, Get, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { OrgDashboardSummaryResponseDto } from './dto/org-dashboard-summary.response.dto';
import { OrgDashboardRepository } from './repositories/org-dashboard.repository';

@ApiTags('org-dashboard')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/dashboard', version: '1' })
export class OrgDashboardController {
  constructor(private readonly repository: OrgDashboardRepository) {}

  @Get('summary')
  @RequiresPermission('read', 'Organisation')
  @ApiOkResponse({ type: OrgDashboardSummaryResponseDto })
  getSummary(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): Promise<OrgDashboardSummaryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.repository.getSummary(orgId);
  }
}
