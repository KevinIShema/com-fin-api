import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsOptional, IsString, MinLength, ValidateIf } from 'class-validator';

export class ClaimAccountDto {
  @ApiProperty({
    description: 'The unique memberCode assigned to the offline/unclaimed member, e.g. CF-7K3P9M',
    example: 'CF-7K3P9M',
  })
  @IsString()
  memberCode!: string;

  @ApiPropertyOptional({ example: '+250788123456', description: 'Phone number to bind to the account' })
  @ValidateIf((dto: ClaimAccountDto) => !dto.email)
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'member@example.com', description: 'Email to bind to the account' })
  @ValidateIf((dto: ClaimAccountDto) => !dto.phone)
  @IsEmail()
  email?: string;

  @ApiProperty({ minLength: 8, example: 'SecurePassword123!' })
  @IsString()
  @MinLength(8)
  password!: string;
}
