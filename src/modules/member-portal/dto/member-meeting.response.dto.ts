import { ApiProperty } from '@nestjs/swagger';

export class MemberMeetingResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orgId!: string;

  @ApiProperty()
  scheduledAt!: Date;

  @ApiProperty({ nullable: true })
  location!: string | null;

  @ApiProperty({ nullable: true })
  agenda!: string | null;

  @ApiProperty({ nullable: true })
  minutes!: string | null;

  @ApiProperty()
  status!: string;

  @ApiProperty({ nullable: true })
  finalizedAt!: Date | null;

  @ApiProperty({ enum: ['yes', 'no', 'maybe', 'no_response'] })
  rsvpStatus!: string;

  @ApiProperty({ nullable: true })
  attendanceStatus!: string | null;
}
