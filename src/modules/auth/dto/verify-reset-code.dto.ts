import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class VerifyResetCodeDto {
  @ApiProperty({ description: 'Email or phone number.', example: 'user@gmail.com' })
  @IsString()
  identifier!: string;

  @ApiProperty({ description: '6-digit code from email.', example: '482913' })
  @IsString()
  @Length(6, 6)
  code!: string;
}
