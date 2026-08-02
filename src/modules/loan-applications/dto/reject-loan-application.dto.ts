import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RejectLoanApplicationDto {
  @ApiProperty({ example: 'Requested amount exceeds what the group can currently lend.' })
  @IsString()
  @MinLength(1)
  decisionReason!: string;
}
