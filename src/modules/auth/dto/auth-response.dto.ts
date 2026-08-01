import { ApiProperty } from '@nestjs/swagger';

export class MembershipSummaryDto {
  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  orgName!: string;

  @ApiProperty({ example: 'member' })
  roleKey!: string;
}

/** A user's single organisation-staff assignment, if any — see StaffClaim's doc comment. */
export class StaffOrgSummaryDto {
  @ApiProperty({ format: 'uuid' })
  staffId!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  orgName!: string;

  @ApiProperty({ example: 'org_admin' })
  roleKey!: string;
}

export class UserSummaryDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ nullable: true })
  email!: string | null;

  @ApiProperty({ nullable: true })
  phone!: string | null;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ enum: ['en', 'rw'] })
  preferredLanguage!: 'en' | 'rw';
}

export class AuthResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ description: 'Seconds until accessToken expiry.' })
  expiresIn!: number;

  @ApiProperty({ type: UserSummaryDto })
  user!: UserSummaryDto;

  @ApiProperty({ type: [MembershipSummaryDto], description: 'Plain "member" relationships only — multi-org.' })
  memberships!: MembershipSummaryDto[];

  @ApiProperty({
    type: StaffOrgSummaryDto,
    nullable: true,
    description: 'This account\'s single organisation-staff assignment (org_admin/treasurer/secretary), if any.',
  })
  staffOrg!: StaffOrgSummaryDto | null;

  @ApiProperty({ nullable: true, example: 'platform_admin' })
  platformRole!: string | null;

  @ApiProperty({ format: 'uuid', nullable: true })
  activeOrgId!: string | null;
}

/** Matches the shared SDK's SessionResult: reissued tokens after select/switch-organisation. */
export class SessionResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({ description: 'Seconds until accessToken expiry.' })
  expiresIn!: number;

  @ApiProperty({ format: 'uuid' })
  activeOrgId!: string;
}
