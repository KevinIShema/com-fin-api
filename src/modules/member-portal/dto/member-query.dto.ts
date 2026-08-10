import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsDateString, IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

export class MemberContributionHistoryQueryDto {
  @ApiPropertyOptional({ default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class MemberExportStatementDto {
  @ApiProperty({ example: '2026-01-01' })
  @IsDateString()
  periodStart!: string;

  @ApiProperty({ example: '2026-06-30' })
  @IsDateString()
  periodEnd!: string;
}

export class MemberRsvpDto {
  @ApiProperty({ enum: ['yes', 'no', 'maybe', 'no_response'] })
  @IsIn(['yes', 'no', 'maybe', 'no_response'])
  status!: 'yes' | 'no' | 'maybe' | 'no_response';
}
