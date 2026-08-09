import { ApiProperty } from '@nestjs/swagger';

export class RotationQueueEntryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  contributionScheduleId!: string | null;

  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiProperty()
  memberFullName!: string;

  @ApiProperty()
  position!: number;

  @ApiProperty()
  scheduledPeriod!: Date;

  @ApiProperty({ enum: ['pending', 'paid_out', 'skipped'] })
  status!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  paidOutTransactionId!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class RotationQueueListResponseDto {
  @ApiProperty({ type: [RotationQueueEntryResponseDto] })
  data!: RotationQueueEntryResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
