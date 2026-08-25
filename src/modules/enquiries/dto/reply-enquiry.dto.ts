import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength } from 'class-validator';

export class ReplyEnquiryDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  message!: string;
}
