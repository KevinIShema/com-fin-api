import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

export class ListLoanApplicationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'approved', 'rejected'] })
  @IsOptional()
  @IsIn(['pending', 'approved', 'rejected'])
  status?: 'pending' | 'approved' | 'rejected';

  @ApiPropertyOptional({ description: 'Free-text search on the applicant\'s name or the loan purpose.' })
  @IsOptional()
  @IsString()
  q?: string;

  @ApiPropertyOptional({ description: 'Only applications created on or after this date.' })
  @IsOptional()
  @IsDateString()
  appliedAfter?: string;

  @ApiPropertyOptional({ description: 'Only applications created on or before this date.' })
  @IsOptional()
  @IsDateString()
  appliedBefore?: string;
}
