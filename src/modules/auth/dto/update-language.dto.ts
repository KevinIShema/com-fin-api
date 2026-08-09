import { ApiProperty } from '@nestjs/swagger';
import { IsIn } from 'class-validator';

export class UpdateLanguageDto {
  @ApiProperty({ enum: ['en', 'rw'] })
  @IsIn(['en', 'rw'])
  preferredLanguage!: 'en' | 'rw';
}
