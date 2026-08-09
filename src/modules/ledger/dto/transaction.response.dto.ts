import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const TRANSACTION_TYPES = ['contribution', 'rotation_payout', 'fee', 'correction', 'manual_adjustment', 'loan_disbursement', 'loan_repayment'];

class PostingLegResponseDto {
  @ApiProperty({ format: 'uuid' })
  accountId!: string;

  @ApiProperty({ enum: ['debit', 'credit'] })
  direction!: string;

  @ApiProperty({ description: 'Whole RWF.', example: '5000' })
  amount!: string;
}

export class TransactionResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ enum: TRANSACTION_TYPES })
  transactionType!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;

  @ApiProperty()
  idempotencyKey!: string;

  @ApiProperty({ format: 'uuid' })
  initiatedBy!: string;

  @ApiProperty()
  occurredAt!: Date;

  @ApiProperty({ type: [PostingLegResponseDto] })
  legs!: PostingLegResponseDto[];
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
