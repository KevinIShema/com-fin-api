import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';

export class AssignGroupDto {
  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'Omit or set null to un-assign (back to ungrouped).' })
  @IsOptional()
  @IsUUID()
  groupId?: string | null;
}
