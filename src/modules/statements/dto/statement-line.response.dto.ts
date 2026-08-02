import { ApiProperty } from '@nestjs/swagger';

class StatementLineTransactionDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  transactionType!: string;
}

export class StatementLineResponseDto {
  @ApiProperty()
  date!: Date;

  @ApiProperty()
  description!: string;

  @ApiProperty({ description: 'Whole RWF. Zero when this line is a credit.' })
  debit!: number;

  @ApiProperty({ description: 'Whole RWF. Zero when this line is a debit.' })
  credit!: number;

  @ApiProperty({ description: 'Whole RWF. The account balance immediately after this line.' })
  runningBalance!: number;

  @ApiProperty({ type: StatementLineTransactionDto })
  transaction!: StatementLineTransactionDto;
}
