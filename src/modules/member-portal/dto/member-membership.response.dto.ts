import { ApiProperty } from '@nestjs/swagger';

export class MemberMembershipOrganisationDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  name!: string;

  @ApiProperty()
  groupType!: string;

  @ApiProperty()
  district!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty()
  defaultLanguage!: string;

  @ApiProperty({ type: String, nullable: true })
  logoUrl!: string | null;
}

export class MemberMembershipModuleDto {
  @ApiProperty()
  moduleKey!: string;

  @ApiProperty()
  enabled!: boolean;
}

export class MemberMembershipResponseDto {
  @ApiProperty()
  id!: string;

  @ApiProperty()
  orgId!: string;

  @ApiProperty()
  role!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  joinedAt!: Date;

  @ApiProperty({ type: MemberMembershipOrganisationDto })
  organisation!: MemberMembershipOrganisationDto;

  @ApiProperty({ type: [MemberMembershipModuleDto] })
  modules!: MemberMembershipModuleDto[];
}
