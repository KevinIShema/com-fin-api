import { ApiProperty } from '@nestjs/swagger';

export class MeetingResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  scheduledAt!: Date;

  @ApiProperty({ nullable: true })
  location!: string | null;

  @ApiProperty({ nullable: true })
  agenda!: string | null;

  @ApiProperty({ nullable: true })
  minutes!: string | null;

  @ApiProperty({ enum: ['scheduled', 'completed', 'cancelled'] })
  status!: string;

  @ApiProperty({ nullable: true })
  finalizedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class MeetingListResponseDto {
  @ApiProperty({ type: [MeetingResponseDto] })
  data!: MeetingResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}

export class AttendanceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  meetingId!: string;

  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiProperty()
  memberFullName!: string;

  @ApiProperty({ enum: ['present', 'absent', 'late', 'excused'] })
  status!: string;

  @ApiProperty()
  recordedAt!: Date;
}
