import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class CreateEnquiryDto {
  @ApiProperty({ example: 'Cannot record a mobile money contribution' })
  @IsString()
  @MinLength(3)
  subject!: string;

  @ApiProperty()
  @IsString()
  @MinLength(3)
  message!: string;
}
