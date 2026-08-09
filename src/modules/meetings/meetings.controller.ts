import { Body, Controller, Get, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiSecurity, ApiTags } from '@nestjs/swagger';
import { CurrentOrg } from '../../common/tenancy/decorators/current-org.decorator';
import { RequiresPermission } from '../../common/rbac/decorators/requires-permission.decorator';
import { Audited } from '../../common/audit/decorators/audited.decorator';
import { assertOrgMatch } from '../../common/tenancy/assert-org-match';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { MeetingsService } from './meetings.service';
import { CreateMeetingDto } from './dto/create-meeting.dto';
import { UpdateMeetingDto } from './dto/update-meeting.dto';
import { RecordAttendanceDto } from './dto/record-attendance.dto';
import { ListMeetingsQueryDto } from './dto/list-meetings.query.dto';
import { MeetingListResponseDto, MeetingResponseDto } from './dto/meeting.response.dto';
import { AttendanceResponseDto } from './dto/attendance.response.dto';
import { MeetingNotFoundError } from './domain/meeting.errors';

@ApiTags('meetings')
@ApiBearerAuth('access-token')
@ApiSecurity('selected-org')
@Controller({ path: 'organisations/:orgId/meetings', version: '1' })
export class MeetingsController {
  constructor(private readonly service: MeetingsService) {}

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
    const { items, total } = await this.service.list(orgId, { page, pageSize });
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
    return this.service.create(orgId, dto);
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
    return this.getOrThrow(orgId, meetingId);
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
    try {
      return await this.service.update(orgId, meetingId, dto);
    } catch (err) {
      if (err instanceof MeetingNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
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
    try {
      return await this.service.listAttendance(orgId, meetingId);
    } catch (err) {
      if (err instanceof MeetingNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  @Post(':meetingId/attendance')
  @RequiresPermission('create', 'Attendance')
  @Audited('attendance.record', 'Attendance')
  @ApiOkResponse({ type: [AttendanceResponseDto] })
  async recordAttendance(
    @CurrentOrg() tenant: TenantRequestContext,
    @Param('orgId', ParseUUIDPipe) orgId: string,
    @Param('meetingId', ParseUUIDPipe) meetingId: string,
    @Body() dto: RecordAttendanceDto,
  ): Promise<AttendanceResponseDto[]> {
    assertOrgMatch(orgId, tenant);
    try {
      return await this.service.recordAttendance(
        orgId,
        meetingId,
        dto.records.map((r) => ({ membershipId: r.membershipId, status: r.status as 'present' | 'absent' | 'excused' })),
      );
    } catch (err) {
      if (err instanceof MeetingNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }

  private async getOrThrow(orgId: string, meetingId: string): Promise<MeetingResponseDto> {
    try {
      return await this.service.get(orgId, meetingId);
    } catch (err) {
      if (err instanceof MeetingNotFoundError) throw new NotFoundException(err.message, { cause: err });
      throw err;
    }
  }
}
