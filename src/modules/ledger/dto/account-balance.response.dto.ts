import { ApiProperty } from '@nestjs/swagger';

export class AccountBalanceResponseDto {
  @ApiProperty({ format: 'uuid' })
  accountId!: string;

  @ApiProperty({ description: 'Whole RWF, derived from ledger_entry rows — never stored.', example: 50000 })
  balance!: number;

  @ApiProperty()
  asOf!: Date;
}
