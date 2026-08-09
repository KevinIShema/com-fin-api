import { ApiProperty } from '@nestjs/swagger';

export class MemberAttendanceSummaryResponseDto {
  @ApiProperty()
  attendedCount!: number;

  @ApiProperty()
  totalMeetings!: number;

  @ApiProperty()
  percentage!: number;
}
