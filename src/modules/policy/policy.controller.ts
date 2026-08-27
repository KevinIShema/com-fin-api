import { Body, Controller, Get, Param, ParseUUIDPipe, Patch } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { PolicyService } from './policy.service';
import { UpdateModuleConfigDto } from './dto/policy.dto';
import type { LoansModulePolicy, MeetingsModulePolicy } from './domain/policy.types';

@ApiTags('policy')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/modules', version: '1' })
export class PolicyController {
  constructor(private readonly policyService: PolicyService) {}

  @Get(':moduleKey/policy')
  @RequiresPermission('read', 'OrganisationModule')
  @ApiOkResponse({ description: 'Effective merged policy for the module.' })
  async getPolicy(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('moduleKey') moduleKey: string,
  ): Promise<MeetingsModulePolicy | LoansModulePolicy> {
    assertOrgMatch(orgId, tenant);
    if (moduleKey === 'meetings') return this.policyService.getMeetingsPolicy(orgId);
    if (moduleKey === 'loans') return this.policyService.getLoansPolicy(orgId);
    return this.policyService.getMeetingsPolicy(orgId);
  }

  @Patch(':moduleKey/config')
  @RequiresPermission('update', 'OrganisationModule')
  @Audited('organisation_module.config_update', 'OrganisationModule')
  @ApiOkResponse({ description: 'Effective policy after config merge.' })
  async updateConfig(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('moduleKey') moduleKey: string,
    @Body() dto: UpdateModuleConfigDto,
  ): Promise<MeetingsModulePolicy | LoansModulePolicy> {
    assertOrgMatch(orgId, tenant);
    await this.policyService.updateModuleConfig(orgId, moduleKey, dto.config, { notifyMembers: dto.notifyMembers });
    if (moduleKey === 'meetings') return this.policyService.getMeetingsPolicy(orgId);
    if (moduleKey === 'loans') return this.policyService.getLoansPolicy(orgId);
    return this.policyService.getMeetingsPolicy(orgId);
  }
}
