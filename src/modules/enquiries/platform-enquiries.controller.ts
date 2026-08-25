import { Body, Controller, Get, HttpCode, HttpStatus, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { RequiresPlatformRole } from '../../common/rbac/decorators/requires-platform-role.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import type { AuthenticatedUser } from '../../common/auth/jwt-payload.interface';
import { EnquiriesService } from './enquiries.service';
import { ReplyEnquiryDto } from './dto/reply-enquiry.dto';
import { UpdateEnquiryStatusDto } from './dto/update-enquiry-status.dto';
import { ListPlatformEnquiriesQueryDto } from './dto/list-platform-enquiries.query.dto';
import { EnquiryListResponseDto, EnquiryResponseDto } from './dto/enquiry.response.dto';
import { EnquiryNotFoundError } from './domain/enquiry.errors';

/**
 * Platform-side of the org<->platform-staff enquiry thread. No @Audited() here
 * — same reasoning as OrganisationLifecycleService: these routes act on a
 * specific org with no tenant session, so audit writes go through
 * writeAsPlatformIntoOrgChain() explicitly in EnquiriesService, joining that
 * org's own chain rather than the null-org platform chain.
 */
@ApiTags('platform-enquiries')
@ApiBearerAuth('access-token')
@RequiresPlatformRole()
@SkipOrgContext()
@Controller({ path: 'platform/enquiries', version: '1' })
export class PlatformEnquiriesController {
  constructor(private readonly service: EnquiriesService) {}

  @Get()
  @ApiOkResponse({ type: EnquiryListResponseDto })
  async list(@Query() query: ListPlatformEnquiriesQueryDto): Promise<EnquiryListResponseDto> {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.service.listForPlatform({ status: query.status, orgId: query.orgId, page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Get(':id')
  @ApiOkResponse({ type: EnquiryResponseDto })
  async get(@Param('id', ParseUUIDPipe) id: string): Promise<EnquiryResponseDto> {
    return this.runOrThrow(() => this.service.getForPlatform(id));
  }

  @Post(':id/replies')
  @ApiCreatedResponse({ type: EnquiryResponseDto })
  async reply(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReplyEnquiryDto,
  ): Promise<EnquiryResponseDto> {
    return this.runOrThrow(() => this.service.replyAsStaff(id, user.id, dto.message));
  }

  @Patch(':id/status')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: EnquiryResponseDto })
  async updateStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateEnquiryStatusDto,
  ): Promise<EnquiryResponseDto> {
    return this.runOrThrow(() => this.service.updateStatus(id, user.id, dto.status));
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
