import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class ApproveLoanApplicationDto {
  @ApiPropertyOptional({ example: 'Approved — invoice matches requested amount.' })
  @IsOptional()
  @IsString()
  decisionReason?: string;
}
