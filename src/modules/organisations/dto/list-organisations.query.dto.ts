import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

export class ListOrganisationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'active', 'suspended', 'archived'] })
  @IsOptional()
  @IsIn(['pending', 'active', 'suspended', 'archived'])
  status?: 'pending' | 'active' | 'suspended' | 'archived';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  groupType?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  district?: string;

  @ApiPropertyOptional({ description: 'Free-text search on organisation name.' })
  @IsOptional()
  @IsString()
  q?: string;
}
