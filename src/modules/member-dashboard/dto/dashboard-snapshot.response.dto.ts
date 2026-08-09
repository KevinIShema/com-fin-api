import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class SavingsSummaryDto {
  @ApiProperty({ format: 'uuid' })
  accountId!: string;

  @ApiProperty()
  balance!: number;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  asOf!: string;
}

export class NextContributionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty({ enum: ['weekly', 'biweekly', 'monthly'] })
  frequency!: string;

  @ApiProperty()
  amountExpected!: number;

  @ApiProperty()
  nextDueDate!: string;

  @ApiProperty({ enum: ['active', 'completed', 'cancelled'] })
  status!: string;
}

export class NextMeetingDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  scheduledAt!: string;

  @ApiPropertyOptional({ nullable: true })
  location!: string | null;

  @ApiPropertyOptional({ nullable: true })
  agenda!: string | null;

  @ApiPropertyOptional({ nullable: true })
  minutes!: string | null;

  @ApiProperty({ enum: ['scheduled', 'completed', 'cancelled'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  finalizedAt!: string | null;
}

export class RotationPositionDto {
  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiProperty()
  memberName!: string;

  @ApiProperty()
  position!: number;

  @ApiProperty({ enum: ['pending', 'paid_out', 'skipped'] })
  status!: string;

  @ApiProperty()
  scheduledPeriod!: string;

  @ApiProperty()
  isCurrentMember!: boolean;
}

export class RotationQueueSummaryDto {
  @ApiPropertyOptional({ nullable: true })
  currentMemberPosition!: number | null;

  @ApiProperty()
  totalPositions!: number;

  @ApiPropertyOptional({ nullable: true })
  nextPayoutPeriod!: string | null;

  @ApiProperty({ type: [RotationPositionDto] })
  queue!: RotationPositionDto[];
}

export class AttendanceSummaryDto {
  @ApiProperty()
  attendedCount!: number;

  @ApiProperty()
  totalMeetings!: number;

  @ApiProperty()
  percentage!: number;
}

export class DashboardTransactionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  transactionType!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty()
  amount!: number;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  occurredAt!: string;
}

export class DashboardSnapshotResponseDto {
  @ApiPropertyOptional({ nullable: true, type: SavingsSummaryDto })
  savings!: SavingsSummaryDto | null;

  @ApiPropertyOptional({ nullable: true, type: NextContributionDto })
  nextContribution!: NextContributionDto | null;

  @ApiPropertyOptional({ nullable: true, type: NextMeetingDto })
  nextMeeting!: NextMeetingDto | null;

  @ApiPropertyOptional({ nullable: true, type: RotationQueueSummaryDto })
  rotation!: RotationQueueSummaryDto | null;

  @ApiPropertyOptional({ nullable: true, type: AttendanceSummaryDto })
  attendance!: AttendanceSummaryDto | null;

  @ApiProperty({ type: [DashboardTransactionDto] })
  recentTransactions!: DashboardTransactionDto[];

  @ApiProperty({ type: [Object] })
  announcements!: unknown[];
}
