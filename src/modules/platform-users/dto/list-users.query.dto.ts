import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

export class ListUsersQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['active', 'suspended', 'deactivated'] })
  @IsOptional()
  @IsIn(['active', 'suspended', 'deactivated'])
  status?: string;

  @ApiPropertyOptional({ description: 'Matches name, email, or phone.' })
  @IsOptional()
  @IsString()
  q?: string;
}
