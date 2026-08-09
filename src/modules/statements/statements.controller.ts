import { Body, Controller, ForbiddenException, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { RequiresModule } from '../../common/rbac/decorators/requires-module.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { StatementsService } from './statements.service';
import { GenerateStatementDto } from './dto/generate-statement.dto';
import { StatementLineResponseDto } from './dto/statement-line.response.dto';
import { StatementAccessDeniedError } from './domain/statement.errors';

@ApiTags('statements')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@RequiresModule('savings')
@Controller({ path: 'organisations/:orgId/statements', version: '1' })
export class StatementsController {
  constructor(private readonly service: StatementsService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  @RequiresPermission('read', 'LedgerEntry')
  @ApiOkResponse({ type: [StatementLineResponseDto] })
  async generate(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: GenerateStatementDto,
  ): Promise<StatementLineResponseDto[]> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.service.generate(orgId, tenant, dto);
    } catch (err) {
      if (err instanceof StatementAccessDeniedError) throw new ForbiddenException(err.message, { cause: err });
      throw err;
    }
  }
}
