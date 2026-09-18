import { ApiProperty } from '@nestjs/swagger';

export class AccountResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  accountNumber!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  ownerMembershipId!: string | null;

  @ApiProperty({ enum: ['member_savings', 'rotation_pool', 'organisation_cash', 'organisation_fee_income', 'member_loan'] })
  accountType!: string;

  @ApiProperty({ enum: ['debit', 'credit'] })
  normalBalanceSide!: string;

  @ApiProperty({ example: 'RWF' })
  currency!: string;

  @ApiProperty({ enum: ['active', 'closed'] })
  status!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class AccountListResponseDto {
  @ApiProperty({ type: [AccountResponseDto] })
  data!: AccountResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
