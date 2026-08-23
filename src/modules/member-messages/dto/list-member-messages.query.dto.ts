import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto';

export class ListMemberMessagesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: ['pending', 'resolved', 'dismissed'] })
  @IsOptional()
  @IsIn(['pending', 'resolved', 'dismissed'])
  status?: 'pending' | 'resolved' | 'dismissed';
}
