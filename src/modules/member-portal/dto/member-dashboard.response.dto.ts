import { ApiProperty } from '@nestjs/swagger';
import { MemberAttendanceSummaryResponseDto } from './member-attendance.response.dto';
import { MemberContributionResponseDto, MemberScheduleResponseDto, MemberSavingsSummaryResponseDto } from './member-savings.response.dto';
import { MemberMeetingResponseDto } from './member-meeting.response.dto';

export class MemberRotationPositionResponseDto {
  @ApiProperty()
  membershipId!: string;

  @ApiProperty()
  memberName!: string;

  @ApiProperty()
  position!: number;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  scheduledPeriod!: Date;

  @ApiProperty()
  isCurrentMember!: boolean;
}

export class MemberRotationSummaryResponseDto {
  @ApiProperty({ nullable: true })
  currentMemberPosition!: number | null;

  @ApiProperty()
  totalPositions!: number;

  @ApiProperty({ nullable: true })
  nextPayoutPeriod!: Date | null;

  @ApiProperty({ type: [MemberRotationPositionResponseDto] })
  queue!: MemberRotationPositionResponseDto[];
}

export class MemberDashboardResponseDto {
  @ApiProperty({ type: MemberSavingsSummaryResponseDto, nullable: true })
  savings!: MemberSavingsSummaryResponseDto | null;

  @ApiProperty({ type: MemberScheduleResponseDto, nullable: true })
  nextContribution!: MemberScheduleResponseDto | null;

  @ApiProperty({ type: MemberMeetingResponseDto, nullable: true })
  nextMeeting!: MemberMeetingResponseDto | null;

  @ApiProperty({ type: MemberRotationSummaryResponseDto, nullable: true })
  rotation!: MemberRotationSummaryResponseDto | null;

  @ApiProperty({ type: MemberAttendanceSummaryResponseDto, nullable: true })
  attendance!: MemberAttendanceSummaryResponseDto | null;

  @ApiProperty({ type: [MemberContributionResponseDto] })
  recentTransactions!: MemberContributionResponseDto[];

  @ApiProperty({ type: [Object] })
  announcements!: [];
}
