import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString } from 'class-validator';

export class CreateGroupDto {
  @ApiProperty({ example: 'Group A' })
  @IsString()
  name!: string;

  @ApiPropertyOptional({ example: '20-member monthly savings cohort' })
  @IsOptional()
  @IsString()
  description?: string;
}
