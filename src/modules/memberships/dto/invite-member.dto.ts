import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsString } from 'class-validator';

export class InviteMemberDto {
  @ApiProperty({ description: 'Email or phone of an existing platform user.', example: 'jean@example.com' })
  @IsString()
  identifier!: string;

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  @IsIn(['org_admin', 'treasurer', 'secretary', 'member'])
  roleKey!: string;
}
