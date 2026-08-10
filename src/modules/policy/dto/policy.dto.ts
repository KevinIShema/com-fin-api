import { ApiProperty } from '@nestjs/swagger';
import { IsObject } from 'class-validator';

export class UpdateModuleConfigDto {
  @ApiProperty({ description: 'Partial module policy overrides merged into org defaults.' })
  @IsObject()
  config!: Record<string, unknown>;
}
