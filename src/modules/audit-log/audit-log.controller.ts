import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { RequiresPlatformRole } from '../../common/rbac/decorators/requires-platform-role.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import { AuditLogSearchRepository } from './repositories/audit-log-search.repository';
import { AuditLogFiltersQueryDto } from './dto/audit-log-filters.query.dto';
import { AuditLogPageResponseDto } from './dto/audit-log.response.dto';

@ApiTags('audit-log')
@ApiBearerAuth('access-token')
@RequiresPlatformRole()
@SkipOrgContext()
@Controller({ path: 'audit-log', version: '1' })
export class AuditLogController {
  constructor(private readonly auditLogSearchRepository: AuditLogSearchRepository) {}

  @Get()
  @ApiOkResponse({ type: AuditLogPageResponseDto })
  async list(@Query() query: AuditLogFiltersQueryDto): Promise<AuditLogPageResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.auditLogSearchRepository.search({
      orgId: query.orgId,
      actorUserId: query.actorUserId,
      action: query.action,
      subjectType: query.subjectType,
      from: query.from,
      to: query.to,
      page,
      pageSize,
    });
    return { data: items, page, pageSize, total };
  }
}
