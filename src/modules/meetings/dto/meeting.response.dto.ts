import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MeetingResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  scheduledAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  location!: string | null;

  @ApiPropertyOptional({ nullable: true })
  agenda!: string | null;

  @ApiPropertyOptional({ nullable: true })
  minutes!: string | null;

  @ApiProperty({ enum: ['scheduled', 'completed', 'cancelled'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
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
