import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RequiresPlatformRole } from '../../common/rbac/decorators/requires-platform-role.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import { PlatformDashboardRepository } from './repositories/platform-dashboard.repository';
import { PlatformDashboardSummaryResponseDto } from './dto/platform-dashboard-summary.response.dto';
import { PlatformDashboardBreakdownResponseDto } from './dto/platform-dashboard-breakdown.response.dto';

@ApiTags('platform-dashboard')
@ApiBearerAuth('access-token')
@RequiresPlatformRole()
@SkipOrgContext()
@Controller({ path: 'platform/dashboard', version: '1' })
export class PlatformDashboardController {
  constructor(private readonly platformDashboardRepository: PlatformDashboardRepository) {}

  @Get('summary')
  @ApiOkResponse({ type: PlatformDashboardSummaryResponseDto })
  getSummary(): Promise<PlatformDashboardSummaryResponseDto> {
    return this.platformDashboardRepository.getSummary();
  }

  @Get('breakdown')
  @ApiOkResponse({ type: PlatformDashboardBreakdownResponseDto })
  getBreakdown(): Promise<PlatformDashboardBreakdownResponseDto> {
    return this.platformDashboardRepository.getBreakdown();
  }
}
