import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

const TRANSACTION_TYPES = ['contribution', 'rotation_payout', 'fee', 'correction', 'manual_adjustment', 'loan_disbursement', 'loan_repayment'];

export class ListTransactionsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: TRANSACTION_TYPES })
  @IsOptional()
  @IsIn(TRANSACTION_TYPES)
  transactionType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  occurredAfter?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString()
  occurredBefore?: string;
}
