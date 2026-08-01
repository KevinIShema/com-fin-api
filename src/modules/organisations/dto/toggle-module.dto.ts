import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class ToggleModuleDto {
  @ApiProperty()
  @IsBoolean()
  enabled!: boolean;
}
