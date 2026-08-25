import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MinLength } from 'class-validator';

// See seed.ts PLATFORM_ROLES — keep these two lists in sync.
const PLATFORM_ROLE_KEYS = ['platform_admin', 'platform_support', 'platform_compliance'] as const;

export class InvitePlatformStaffDto {
  @ApiProperty({ description: 'Email or phone of an existing platform user, or an email for a brand-new hire.' })
  @IsString()
  identifier!: string;

  @ApiPropertyOptional({
    description: 'Required only when the identifier matches no existing account — becomes the new hire\'s name.',
  })
  @IsOptional()
  @IsString()
  @MinLength(1)
  fullName?: string;

  @ApiProperty({ enum: PLATFORM_ROLE_KEYS })
  @IsIn(PLATFORM_ROLE_KEYS)
  roleKey!: string;
}

export class AssignPlatformRoleDto {
  @ApiProperty({ enum: PLATFORM_ROLE_KEYS })
  @IsIn(PLATFORM_ROLE_KEYS)
  roleKey!: string;
}
