import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class SuspendOrganisationDto {
  @ApiProperty({ example: 'Compliance review in progress.' })
  @IsString()
  @MinLength(3)
  reason!: string;
}
