import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length, MinLength } from 'class-validator';

export class ResetPasswordDto {
  @ApiProperty({ description: 'Email or phone number.', example: 'jane@example.com' })
  @IsString()
  identifier!: string;

  @ApiProperty({ description: '6-digit code from the forgot-password step.', example: '482913' })
  @IsString()
  @Length(6, 6)
  code!: string;

  @ApiProperty({ minLength: 8, example: 'correct-horse-battery-staple' })
  @IsString()
  @MinLength(8)
  newPassword!: string;
}
