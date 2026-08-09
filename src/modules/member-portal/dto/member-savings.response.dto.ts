import { ApiProperty } from '@nestjs/swagger';

export class MemberSavingsSummaryResponseDto {
  @ApiProperty()
  accountId!: string;

  @ApiProperty()
  balance!: number;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  asOf!: Date;
}

export class MemberContributionResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orgId!: string;

  @ApiProperty()
  transactionType!: string;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty()
  amount!: number;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  occurredAt!: Date;
}

export class MemberScheduleResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  frequency!: string;

  @ApiProperty()
  amountExpected!: number;

  @ApiProperty()
  nextDueDate!: Date;

  @ApiProperty()
  status!: string;
}

export class MemberMissedContributionResponseDto {
  @ApiProperty()
  scheduleId!: string;

  @ApiProperty()
  scheduleName!: string;

  @ApiProperty()
  periodStart!: Date;

  @ApiProperty()
  periodEnd!: Date;

  @ApiProperty()
  amountExpected!: number;
}

export class MemberStatementExportResponseDto {
  @ApiProperty()
  csv!: string;

  @ApiProperty()
  filename!: string;
}
