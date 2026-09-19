import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

export class ListMembershipsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['active', 'suspended', 'left'] })
  @IsOptional()
  @IsIn(['active', 'suspended', 'left'])
  status?: 'active' | 'suspended' | 'left';

  @ApiPropertyOptional({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  @IsOptional()
  @IsIn(['org_admin', 'treasurer', 'secretary', 'member'])
  roleKey?: string;

  @ApiPropertyOptional({ format: 'uuid', description: 'Only plain members can belong to a group — this filter never matches organisation staff.' })
  @IsOptional()
  @IsUUID()
  groupId?: string;

  @ApiPropertyOptional({ description: 'Free-text search on name, email, phone, or account number.' })
  @IsOptional()
  @IsString()
  q?: string;
}
