import { ApiProperty } from '@nestjs/swagger';

export class PlatformUserResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ nullable: true })
  email!: string | null;

  @ApiProperty({ nullable: true })
  phone!: string | null;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ enum: ['en', 'rw'] })
  preferredLanguage!: string;

  @ApiProperty({ enum: ['active', 'suspended', 'deactivated'] })
  status!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class PlatformUserListResponseDto {
  @ApiProperty({ type: [PlatformUserResponseDto] })
  data!: PlatformUserResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}

export class UserMembershipSummaryResponseDto {
  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  orgName!: string;

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  roleKey!: string;

  @ApiProperty({ enum: ['active', 'suspended', 'left'] })
  status!: string;

  @ApiProperty()
  joinedAt!: Date;
}

export class LoginHistoryEntryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  occurredAt!: Date;

  @ApiProperty({ nullable: true })
  ipAddress!: string | null;

  @ApiProperty({ nullable: true })
  userAgent!: string | null;

  @ApiProperty({ enum: ['success', 'failed_credentials', 'failed_mfa'] })
  outcome!: string;
}
