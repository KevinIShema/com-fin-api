import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional } from 'class-validator';

export class UpdateMembershipDto {
  @ApiPropertyOptional({ enum: ['active', 'suspended', 'left'] })
  @IsOptional()
  @IsIn(['active', 'suspended', 'left'])
  status?: 'active' | 'suspended' | 'left';
}
