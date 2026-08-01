import { ApiPropertyOptional, ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsOptional, IsString, MinLength, ValidateNested } from 'class-validator';

export class FoundingAdminDto {
  @ApiProperty({ example: 'Jane Uwimana' })
  @IsString()
  fullName!: string;

  @ApiProperty({
    example: 'jane@example.com',
    description: 'Required — org_admin is organisation staff, and staff sign in with email, never a phone number.',
  })
  @IsEmail()
  email!: string;

  @ApiPropertyOptional({ example: '+250788123456', description: 'Optional contact number — not usable for login.' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({
    minLength: 8,
    description: 'If omitted, a temporary password is generated and returned once in the response.',
  })
  @IsOptional()
  @IsString()
  @MinLength(8)
  initialPassword?: string;
}

export class RegisterOrganisationDto {
  @ApiProperty({ example: 'Kigali Savers' })
  @IsString()
  name!: string;

  @ApiProperty({ enum: ['ibimina', 'savings_group', 'cooperative', 'church_group', 'other'] })
  @IsIn(['ibimina', 'savings_group', 'cooperative', 'church_group', 'other'])
  groupType!: string;

  @ApiProperty({ example: 'Gasabo' })
  @IsString()
  district!: string;

  @ApiPropertyOptional({ default: 'RWF' })
  @IsOptional()
  @IsString()
  currency?: string;

  @ApiPropertyOptional({ enum: ['en', 'rw'], default: 'rw' })
  @IsOptional()
  @IsIn(['en', 'rw'])
  defaultLanguage?: string;

  @ApiPropertyOptional({
    type: FoundingAdminDto,
    description: 'When provided, creates the organisation and its founding org_admin atomically.',
  })
  @IsOptional()
  @ValidateNested()
  @Type(() => FoundingAdminDto)
  initialAdmin?: FoundingAdminDto;
}
