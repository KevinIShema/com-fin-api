import { ApiProperty } from '@nestjs/swagger';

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

  @ApiProperty({ enum: ['present', 'absent', 'excused'] })
  status!: string;

  @ApiProperty()
  recordedAt!: Date;
}
