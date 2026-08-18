import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class UpdateOrganisationDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  district?: string;

  @ApiPropertyOptional({ enum: ['en', 'rw'] })
  @IsOptional()
  @IsIn(['en', 'rw'])
  defaultLanguage?: string;

  @ApiPropertyOptional({ description: 'Shown to an invited member before they can accept an invite to this organisation.' })
  @IsOptional()
  @IsString()
  termsAndConditions?: string;
}
