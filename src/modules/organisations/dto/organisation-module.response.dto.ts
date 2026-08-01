import { ApiProperty } from '@nestjs/swagger';

export class OrganisationModuleResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  moduleKey!: string;

  @ApiProperty()
  enabled!: boolean;

  @ApiProperty({ nullable: true, type: Object })
  config!: Record<string, unknown> | null;

  @ApiProperty({ nullable: true })
  enabledAt!: Date | null;

  @ApiProperty({ nullable: true, format: 'uuid' })
  enabledBy!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
