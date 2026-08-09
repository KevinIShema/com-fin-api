import { ApiProperty } from '@nestjs/swagger';

export class ContributionScheduleResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ nullable: true, format: 'uuid' })
  groupId!: string | null;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: ['weekly', 'biweekly', 'monthly'] })
  frequency!: string;

  @ApiProperty({ description: 'Whole RWF.' })
  amountExpected!: number;

  @ApiProperty()
  startDate!: Date;

  @ApiProperty({ nullable: true })
  endDate!: Date | null;

  @ApiProperty({ enum: ['active', 'completed', 'cancelled'] })
  status!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class ContributionScheduleListResponseDto {
  @ApiProperty({ type: [ContributionScheduleResponseDto] })
  data!: ContributionScheduleResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
