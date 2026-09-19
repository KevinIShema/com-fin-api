import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsBoolean, IsDateString, IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

const LOAN_STATUSES = ['pending', 'under_review', 'approved', 'disbursed', 'rejected', 'expired'] as const;

export class ListLoanApplicationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: LOAN_STATUSES })
  @IsOptional()
  @IsIn(LOAN_STATUSES)
  status?: (typeof LOAN_STATUSES)[number];

  @ApiPropertyOptional({
    description: 'Only applications still open for the requesting officer to vote on (under review, not yet voted).',
  })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true')
  @IsBoolean()
  awaitingMyVote?: boolean;

  @ApiPropertyOptional({ description: 'Free-text search on the applicant\'s name or the loan purpose.' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Staff-only: restrict to one member\'s applications.' })
  @IsOptional()
  @IsUUID()
  membershipId?: string;

  @ApiPropertyOptional({ description: 'Only applications created on or after this date.' })
  @IsOptional()
  @IsDateString()
  appliedAfter?: string;

  @ApiPropertyOptional({ description: 'Only applications created on or before this date.' })
  @IsOptional()
  @IsDateString()
  appliedBefore?: string;
}
