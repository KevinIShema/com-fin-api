import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';

export class TransferMemberDto {
  @ApiPropertyOptional({ format: 'uuid', description: 'Required for POST /memberships/transfer; omitted when membershipId is in the path.' })
  @IsOptional()
  @IsUUID()
  membershipId?: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  toOrgId!: string;

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  @IsIn(['org_admin', 'treasurer', 'secretary', 'member'])
  roleKey!: string;
}
