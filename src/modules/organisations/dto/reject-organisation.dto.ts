import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class RejectOrganisationDto {
  @ApiProperty({ example: 'Duplicate registration of an existing group.' })
  @IsString()
  @MinLength(3)
  reason!: string;
}
