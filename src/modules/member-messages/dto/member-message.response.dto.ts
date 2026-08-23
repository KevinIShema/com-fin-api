import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MemberMessageResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  meetingId!: string | null;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ enum: ['pending', 'resolved', 'dismissed'] })
  status!: string;

  @ApiProperty({ format: 'uuid' })
  submittedByUserId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  resolvedByUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  resolvedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  resolutionNote!: string | null;

  @ApiProperty()
  createdAt!: Date;
}

export class MemberMessageListResponseDto {
  @ApiProperty({ type: [MemberMessageResponseDto] })
  data!: MemberMessageResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
