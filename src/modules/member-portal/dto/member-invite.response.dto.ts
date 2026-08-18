import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsOptional } from 'class-validator';

export class MemberPendingInviteResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  orgName!: string;

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  roleKey!: string;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty({ nullable: true, description: "The organisation's terms & conditions text — must be agreed to before accepting, when present." })
  termsSnapshot!: string | null;

  @ApiProperty()
  createdAt!: Date;
}

export class AcceptMemberInviteDto {
  @ApiProperty({ required: false, description: 'Required (and must be true) when the invite carries a termsSnapshot.' })
  @IsOptional()
  @IsBoolean()
  agreedToTerms?: boolean;
}
