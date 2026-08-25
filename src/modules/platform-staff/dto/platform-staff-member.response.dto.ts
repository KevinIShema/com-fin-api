import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class PlatformStaffMemberResponseDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ nullable: true })
  email!: string | null;

  @ApiProperty({ nullable: true })
  phone!: string | null;

  @ApiProperty({ enum: ['platform_admin', 'platform_support', 'platform_compliance'] })
  roleKey!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  grantedAt!: Date;
}

export class InvitePlatformStaffResponseDto extends PlatformStaffMemberResponseDto {
  @ApiPropertyOptional({
    description: 'Present only when this invite created a brand-new account — show this once, it is never retrievable again.',
  })
  temporaryPassword?: string;
}
