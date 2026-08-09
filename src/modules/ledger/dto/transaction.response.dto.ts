import { ApiProperty } from '@nestjs/swagger';

export class TransactionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({
    enum: ['contribution', 'rotation_payout', 'fee', 'correction', 'manual_adjustment', 'loan_disbursement'],
  })
  transactionType!: string;

  @ApiProperty({ nullable: true })
  description!: string | null;

  @ApiProperty()
  idempotencyKey!: string;

  @ApiProperty({ format: 'uuid' })
  initiatedBy!: string;

  @ApiProperty()
  occurredAt!: Date;

  @ApiProperty()
  createdAt!: Date;
}

export class TransactionListResponseDto {
  @ApiProperty({ type: [TransactionResponseDto] })
  data!: TransactionResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}

export class LedgerEntryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  transactionId!: string;

  @ApiProperty({ format: 'uuid' })
  accountId!: string;

  @ApiProperty({ enum: ['debit', 'credit'] })
  direction!: string;

  @ApiProperty({ description: 'Whole RWF.' })
  amount!: number;

  @ApiProperty()
  createdAt!: Date;
}
