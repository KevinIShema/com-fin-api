import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class SuspendMemberDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  reason?: string;
}
