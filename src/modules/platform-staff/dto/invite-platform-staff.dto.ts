import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';

// MVP: platform_admin is the only platform-scope role (see seed.ts).
const PLATFORM_ROLE_KEYS = ['platform_admin'] as const;

export class InvitePlatformStaffDto {
  @ApiProperty({ description: 'Email or phone of an existing platform user.' })
  @IsString()
  identifier!: string;

  @ApiProperty({ enum: PLATFORM_ROLE_KEYS })
  @IsIn(PLATFORM_ROLE_KEYS)
  roleKey!: string;
}

export class AssignPlatformRoleDto {
  @ApiProperty({ enum: PLATFORM_ROLE_KEYS })
  @IsIn(PLATFORM_ROLE_KEYS)
  roleKey!: string;
}
