import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MinLength, ValidateIf } from 'class-validator';
import { isStaffRoleKey } from '../domain/membership.types';

export class RegisterMemberDto {
  @ApiProperty({ example: 'Jean Baptiste' })
  @IsString()
  fullName!: string;

  @ApiPropertyOptional({
    example: 'jean@example.com',
    description:
      'Required when roleKey is org_admin/treasurer/secretary — organisation staff sign in with email, never a phone number.',
  })
  @ValidateIf((dto: RegisterMemberDto) => isStaffRoleKey(dto.roleKey) || !dto.phone)
  @IsEmail()
  email?: string;

  @ApiPropertyOptional({ example: '+250788123456', description: 'Contact number — not usable for a staff login.' })
  @ValidateIf((dto: RegisterMemberDto) => !isStaffRoleKey(dto.roleKey) && !dto.email)
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ enum: ['en', 'rw'], default: 'rw' })
  @IsOptional()
  @IsIn(['en', 'rw'])
  preferredLanguage?: 'en' | 'rw';

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  @IsIn(['org_admin', 'treasurer', 'secretary', 'member'])
  roleKey!: string;

  @ApiPropertyOptional({
    minLength: 8,
    description: 'If omitted, a temporary password is generated and returned once in the response.',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  initialPassword?: string;
}
