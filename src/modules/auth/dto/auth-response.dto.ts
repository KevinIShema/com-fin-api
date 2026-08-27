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

/** One organisation-staff assignment — see StaffClaim's doc comment. An account can hold several, one per org. */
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

  @ApiProperty({ description: 'Short human-typeable code identifying this user, e.g. for an org admin to invite them by ID.', example: 'CF-7K3P9M' })
  memberCode!: string;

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
    type: [StaffOrgSummaryDto],
    description: 'This account\'s organisation-staff assignments (org_admin/treasurer/secretary) — one per org, any number of orgs.',
  })
  staffOrgs!: StaffOrgSummaryDto[];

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
