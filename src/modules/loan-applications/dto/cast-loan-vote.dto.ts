import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class CastLoanVoteDto {
  @ApiProperty({ enum: ['approve', 'reject'] })
  @IsIn(['approve', 'reject'])
  decision!: 'approve' | 'reject';

  @ApiPropertyOptional({ description: 'Optional reasoning shown to the other committee members.', example: 'Repayment history is solid.' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
