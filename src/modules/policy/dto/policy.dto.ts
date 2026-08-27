import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsObject, IsOptional } from 'class-validator';

export class UpdateModuleConfigDto {
  @ApiProperty({ description: 'Partial module policy overrides merged into org defaults.' })
  @IsObject()
  config!: Record<string, unknown>;

  @ApiPropertyOptional({
    description: 'When true, send every member an announcement notification about this rule change.',
  })
  @IsOptional()
  @IsBoolean()
  notifyMembers?: boolean;
}
