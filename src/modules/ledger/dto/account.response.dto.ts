import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

const ACCOUNT_TYPES = ['member_savings', 'rotation_pool', 'organisation_cash', 'organisation_fee_income', 'member_loan'];

export class AccountResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  ownerMembershipId!: string | null;

  @ApiProperty({ enum: ACCOUNT_TYPES })
  accountType!: string;

  @ApiProperty({ enum: ['debit', 'credit'] })
  normalBalanceSide!: string;

  @ApiProperty()
  currency!: string;

  @ApiProperty({ enum: ['active', 'closed'] })
  status!: string;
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
