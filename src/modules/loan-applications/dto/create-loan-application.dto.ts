import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsNumber, IsOptional, IsString, Max, Min, MinLength } from 'class-validator';

export class CreateLoanApplicationDto {
  @ApiProperty({ description: 'Whole RWF.', example: 50000 })
  @IsInt()
  @Min(1)
  requestedAmount!: number;

  @ApiProperty({ description: 'The member\'s own message/letter explaining what the loan is for.', example: 'School fees for my daughter, due end of month.' })
  @IsString()
  @MinLength(1)
  purpose!: string;

  @ApiPropertyOptional({ description: 'Annual percentage, e.g. 5 for 5%. Storage only — no amortization/compounding calculated.', example: 5 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  interestRate?: number;

  @ApiPropertyOptional({ example: 6 })
  @IsOptional()
  @IsInt()
  @Min(1)
  termMonths?: number;
}
