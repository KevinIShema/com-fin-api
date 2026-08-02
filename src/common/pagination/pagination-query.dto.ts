import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { PAGINATION_DEFAULTS } from './pagination.constants';

/** Shared page/pageSize query params — extend per-endpoint with additional filters. */
export class PaginationQueryDto {
  @ApiPropertyOptional({ minimum: 1, default: PAGINATION_DEFAULTS.defaultPage })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number = PAGINATION_DEFAULTS.defaultPage;

  @ApiPropertyOptional({ minimum: 1, maximum: PAGINATION_DEFAULTS.maxPageSize, default: PAGINATION_DEFAULTS.defaultPageSize })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(PAGINATION_DEFAULTS.maxPageSize)
  pageSize?: number = PAGINATION_DEFAULTS.defaultPageSize;
}

export interface Paginated<T> {
  data: T[];
  page: number;
  pageSize: number;
  total: number;
}
