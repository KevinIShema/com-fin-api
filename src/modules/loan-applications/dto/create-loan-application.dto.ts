import { ApiProperty } from '@nestjs/swagger';
import { IsInt, IsString, Min, MinLength } from 'class-validator';

export class CreateLoanApplicationDto {
  @ApiProperty({ description: 'Whole RWF.', example: 50000 })
  @IsInt()
  @Min(1)
  requestedAmount!: number;

  @ApiProperty({ description: 'The member\'s own message/letter explaining what the loan is for.', example: 'School fees for my daughter, due end of month.' })
  @IsString()
  @MinLength(1)
  purpose!: string;
}
