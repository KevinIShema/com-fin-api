import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LedgerEntryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  accountId!: string;

  @ApiProperty({ enum: ['debit', 'credit'] })
  direction!: string;

  @ApiProperty({ description: 'Whole RWF.', example: '5000' })
  amount!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty({ format: 'uuid' })
  transactionId!: string;

  @ApiProperty()
  transactionType!: string;

  @ApiPropertyOptional({ nullable: true })
  transactionDescription!: string | null;

  @ApiProperty()
  occurredAt!: Date;
}

export class LedgerEntryListResponseDto {
  @ApiProperty({ type: [LedgerEntryResponseDto] })
  data!: LedgerEntryResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
