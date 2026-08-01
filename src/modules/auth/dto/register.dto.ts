import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MinLength, ValidateIf } from 'class-validator';

export class RegisterDto {
  @ApiPropertyOptional({ example: 'jane@example.com' })
  @ValidateIf((dto: RegisterDto) => !dto.phone)
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+250788123456' })
  @ValidateIf((dto: RegisterDto) => !dto.email)
  @IsString()
  phone?: string;

  @ApiProperty({ minLength: 8, example: 'correct-horse-battery-staple' })
  @IsString()
  @MinLength(8)
  password!: string;

  @ApiProperty({ example: 'Jane Uwimana' })
  @IsString()
  fullName!: string;

  @ApiPropertyOptional({ enum: ['en', 'rw'], default: 'rw' })
  @IsOptional()
  @IsIn(['en', 'rw'])
  preferredLanguage?: 'en' | 'rw';
}
