import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { AuthenticatedUser, TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { EnquiriesService } from './enquiries.service';
import { CreateEnquiryDto } from './dto/create-enquiry.dto';
import { ReplyEnquiryDto } from './dto/reply-enquiry.dto';
import { ListEnquiriesQueryDto } from './dto/list-enquiries.query.dto';
import { EnquiryListResponseDto, EnquiryResponseDto } from './dto/enquiry.response.dto';
import { EnquiryNotFoundError } from './domain/enquiry.errors';

/**
 * Org-side of the lightweight org<->platform-staff enquiry thread — see plan
 * doc. Deliberately not gated by @RequiresModule: this is infra-level support,
 * not a toggleable business module, same call already made in com-fin-admin
 * (Support isn't in MODULE_CATALOGUE).
 */
@ApiTags('enquiries')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/enquiries', version: '1' })
export class EnquiriesController {
  constructor(private readonly service: EnquiriesService) {}

  @Get()
  @RequiresPermission('read', 'Enquiry')
  @ApiOkResponse({ type: EnquiryListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListEnquiriesQueryDto,
  ): Promise<EnquiryListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.listForOrg(orgId, { status: query.status, page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Get(':id')
  @RequiresPermission('read', 'Enquiry')
  @ApiOkResponse({ type: EnquiryResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<EnquiryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.getForOrg(orgId, id));
  }

  @Post()
  @RequiresPermission('create', 'Enquiry')
  @Audited('enquiry.create', 'Enquiry')
  @ApiCreatedResponse({ type: EnquiryResponseDto })
  async create(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateEnquiryDto,
  ): Promise<EnquiryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.service.createForOrg(orgId, user.id, dto);
  }

  @Post(':id/replies')
  @RequiresPermission('create', 'Enquiry')
  @Audited('enquiry.reply', 'Enquiry')
  @ApiCreatedResponse({ type: EnquiryResponseDto })
  async reply(
    @CurrentOrg() tenant: TenantRequestContext,
    @CurrentUser() user: AuthenticatedUser,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyEnquiryDto,
  ): Promise<EnquiryResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.service.replyAsOrg(orgId, id, user.id, dto.message));
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof EnquiryNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
