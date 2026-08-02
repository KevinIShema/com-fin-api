import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsInt, IsOptional, IsString, Min } from 'class-validator';

export class CreateContributionScheduleDto {
  @ApiProperty({ example: 'Weekly savings' })
  @IsString()
  name!: string;

  @ApiProperty({ enum: ['weekly', 'biweekly', 'monthly'] })
  @IsIn(['weekly', 'biweekly', 'monthly'])
  frequency!: string;

  @ApiProperty({ description: 'Whole RWF.', example: 5000 })
  @IsInt()
  @Min(1)
  amountExpected!: number;

  @ApiProperty({ example: '2026-08-01' })
  @IsDateString()
  startDate!: string;

  @ApiPropertyOptional({ example: '2026-12-31' })
  @IsOptional()
  @IsDateString()
  endDate?: string;
}
