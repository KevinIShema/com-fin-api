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

export class RegisterOrganisationResponseDto extends OrganisationResponseDto {
  @ApiProperty({
    required: false,
    description: 'Present only when a founding admin was created without an explicit initialPassword — show this once.',
  })
  foundingAdminTemporaryPassword?: string;
}
