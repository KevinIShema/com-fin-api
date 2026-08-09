import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateLanguageDto {
  @ApiProperty({ enum: ['en', 'rw'] })
  @IsIn(['en', 'rw'])
  language!: 'en' | 'rw';
}
