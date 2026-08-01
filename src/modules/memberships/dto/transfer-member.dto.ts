import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsUUID } from 'class-validator';

export class TransferMemberDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  membershipId!: string;

  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  toOrgId!: string;

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  @IsIn(['org_admin', 'treasurer', 'secretary', 'member'])
  roleKey!: string;
}
