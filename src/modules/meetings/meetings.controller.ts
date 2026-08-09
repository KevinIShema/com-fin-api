import {
  Body,
  ConflictException,
  Controller,
  Get,
  NotFoundException,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { MeetingFinalizedError, MeetingNotFoundError } from './domain/meeting.errors';
import {
  CreateMeetingDto,
  ListMeetingsQueryDto,
  RecordAttendanceDto,
  UpdateMeetingDto,
} from './dto/meeting.dto';
import { AttendanceResponseDto, MeetingListResponseDto, MeetingResponseDto } from './dto/meeting.response.dto';
import { MeetingsService } from './meetings.service';

@ApiTags('meetings')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/meetings', version: '1' })
export class MeetingsController {
  constructor(private readonly meetingsService: MeetingsService) {}

  @Get()
  @RequiresPermission('read', 'Meeting')
  @ApiOkResponse({ type: MeetingListResponseDto })
  async list(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Query() query: ListMeetingsQueryDto,
  ): Promise<MeetingListResponseDto> {
    assertOrgMatch(orgId, tenant);
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? 20;
    const { items, total } = await this.meetingsService.list(orgId, { page, pageSize });
    return { data: items, page, pageSize, total };
  }

  @Post()
  @RequiresPermission('create', 'Meeting')
  @Audited('meeting.create', 'Meeting')
  @ApiCreatedResponse({ type: MeetingResponseDto })
  async create(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Body() dto: CreateMeetingDto,
  ): Promise<MeetingResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.meetingsService.create(orgId, dto);
  }

  @Get(':meetingId')
  @RequiresPermission('read', 'Meeting')
  @ApiOkResponse({ type: MeetingResponseDto })
  async get(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
  ): Promise<MeetingResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.meetingsService.get(orgId, meetingId));
  }

  @Patch(':meetingId')
  @RequiresPermission('update', 'Meeting')
  @Audited('meeting.update', 'Meeting')
  @ApiOkResponse({ type: MeetingResponseDto })
  async update(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() dto: UpdateMeetingDto,
  ): Promise<MeetingResponseDto> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.meetingsService.update(orgId, meetingId, dto));
  }

  @Get(':meetingId/attendance')
  @RequiresPermission('read', 'Attendance')
  @ApiOkResponse({ type: [AttendanceResponseDto] })
  async listAttendance(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
  ): Promise<AttendanceResponseDto[]> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() => this.meetingsService.listAttendance(orgId, meetingId));
  }

  @Post(':meetingId/attendance')
  @RequiresPermission('update', 'Attendance')
  @Audited('attendance.record', 'Attendance')
  @ApiOkResponse({ type: [AttendanceResponseDto] })
  async recordAttendance(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() dto: RecordAttendanceDto,
  ): Promise<AttendanceResponseDto[]> {
    assertOrgMatch(orgId, tenant);
    return this.runOrThrow(() =>
      this.meetingsService.recordAttendance(
        orgId,
        meetingId,
        dto.records.map((record) => ({ membershipId: record.membershipId, status: record.status })),
      ),
    );
  }

  private async runOrThrow<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      if (err instanceof MeetingNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof MeetingFinalizedError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }
}
