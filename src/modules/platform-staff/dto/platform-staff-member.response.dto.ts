import { ApiProperty } from '@nestjs/swagger';

export class PlatformStaffMemberResponseDto {
  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ nullable: true })
  email!: string | null;

  @ApiProperty({ nullable: true })
  phone!: string | null;

  @ApiProperty({ enum: ['platform_admin'] })
  roleKey!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  grantedAt!: Date;
}
