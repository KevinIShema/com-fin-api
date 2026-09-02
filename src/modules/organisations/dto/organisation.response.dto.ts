import { ApiProperty } from '@nestjs/swagger';

export class OrganisationResponseDto {
  @ApiProperty({ format: 'uuid' })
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

  @ApiProperty({ enum: ['pending', 'active', 'suspended', 'archived'] })
  status!: string;

  @ApiProperty({ nullable: true, description: 'Shown to an invited member before they can accept an invite to this organisation.' })
  termsAndConditions!: string | null;

  @ApiProperty({ nullable: true, description: 'Advisory cap on active member count, set by platform staff. Null = unlimited.' })
  maxMembers!: number | null;

  @ApiProperty({ nullable: true, description: 'Advisory cap on monthly transaction volume (whole RWF), set by platform staff. Null = unlimited.' })
  maxMonthlyVolume!: number | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class OrganisationListItemResponseDto extends OrganisationResponseDto {
  @ApiProperty()
  memberCount!: number;
}

export class OrganisationListResponseDto {
  @ApiProperty({ type: [OrganisationListItemResponseDto] })
  data!: OrganisationListItemResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}

export class InvitationEmailStatusDto {
  @ApiProperty()
  sent!: boolean;

  @ApiProperty({ required: false })
  error?: string;
}

export class RegisterOrganisationResponseDto extends OrganisationResponseDto {
  @ApiProperty({
    required: false,
    description: 'Present only when a founding admin was created without an explicit initialPassword — show this once.',
  })
  foundingAdminTemporaryPassword?: string;

  @ApiProperty({
    required: false,
    description: 'Direct activation link for the founding admin to set their password.',
  })
  inviteLink?: string;

  @ApiProperty({
    required: false,
    description: 'Status of the invitation email delivery.',
    type: InvitationEmailStatusDto,
  })
  invitationEmail?: InvitationEmailStatusDto;
}
