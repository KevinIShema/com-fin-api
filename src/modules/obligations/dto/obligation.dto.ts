import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class ListObligationsQueryDto {
  @ApiPropertyOptional({ default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number;

  @ApiPropertyOptional({ default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  pageSize?: number;

  @ApiPropertyOptional({ enum: ['pending', 'overdue', 'paid', 'waived'] })
  @IsOptional()
  @IsIn(['pending', 'overdue', 'paid', 'waived'])
  status?: 'pending' | 'overdue' | 'paid' | 'waived';
}

export class ObligationResponseDto {
  @ApiProperty() id!: string;
  @ApiProperty() orgId!: string;
  @ApiProperty() membershipId!: string;
  @ApiProperty() obligationType!: string;
  @ApiProperty() sourceType!: string;
  @ApiPropertyOptional({ nullable: true }) sourceId!: string | null;
  @ApiProperty({ description: 'Whole RWF.' }) amount!: number;
  @ApiProperty({ description: 'Whole RWF, applied so far (via a verified loan repayment or a full collect()).' }) paidAmount!: number;
  @ApiProperty({ description: 'Whole RWF. amount - paidAmount.' }) remainingAmount!: number;
  @ApiPropertyOptional({ nullable: true }) dueDate!: string | null;
  @ApiProperty() status!: string;
  @ApiPropertyOptional({ nullable: true }) description!: string | null;
  @ApiPropertyOptional({ nullable: true }) paidTransactionId!: string | null;
  @ApiProperty() createdAt!: string;
}

export class ObligationListResponseDto {
  @ApiProperty({ type: [ObligationResponseDto] }) data!: ObligationResponseDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class MarkOverdueResponseDto {
  @ApiProperty() updated!: number;
}

export class RunLoanEnforcementResponseDto {
  @ApiProperty({ description: 'Overdue-loan notifications sent.' }) notified!: number;
  @ApiProperty({ description: 'Late fees assessed.' }) feesAssessed!: number;
}
