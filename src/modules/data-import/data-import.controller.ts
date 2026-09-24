import { Body, Controller, Get, Header, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiProduces, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { DataImportService } from './data-import.service';
import { ExecuteImportDto, PreviewImportDto } from './dto/data-import.dto';
import { ImportExecuteResponseDto, ImportPreviewResponseDto } from './dto/data-import-response.dto';

@ApiTags('data-import')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('members')
@Controller({ path: 'organisations/:orgId/data-import', version: '1' })
export class DataImportController {
  constructor(private readonly dataImportService: DataImportService) {}

  @Get('template')
  @RequiresPermission('read', 'Membership')
  @ApiProduces('text/csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="fincom_members_import_template.csv"')
  getTemplate(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
  ): string {
    assertOrgMatch(orgId, tenant);
    return this.dataImportService.getTemplateCsv();
  }

  @Post('preview')
  @RequiresPermission('create', 'Membership')
  @ApiOkResponse({ type: ImportPreviewResponseDto, description: 'Dry-run preview and validation of member import payload' })
  async preview(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: PreviewImportDto,
  ): Promise<ImportPreviewResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.dataImportService.preview(orgId, dto);
  }

  @Post('execute')
  @RequiresPermission('create', 'Membership')
  @Audited('data_import.execute', 'Membership')
  @ApiCreatedResponse({ type: ImportExecuteResponseDto, description: 'Atomically creates members and posts opening balance ledger entries' })
  async execute(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: ExecuteImportDto,
  ): Promise<ImportExecuteResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.dataImportService.execute(orgId, user.id, dto);
  }
}
