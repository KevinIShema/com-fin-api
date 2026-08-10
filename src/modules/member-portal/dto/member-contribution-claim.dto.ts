import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

export const MEMBER_PAYMENT_PROVIDERS = ['mtn_momo', 'airtel_money', 'bank_transfer', 'linked_account'] as const;
export type MemberPaymentProvider = (typeof MEMBER_PAYMENT_PROVIDERS)[number];

export class MemberClaimContributionDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  contributionScheduleId?: string;

  @ApiProperty({ description: 'Whole RWF.', example: 50000 })
  @IsInt()
  @Min(1)
  amount!: number;

  @ApiProperty({ enum: MEMBER_PAYMENT_PROVIDERS })
  @IsIn(MEMBER_PAYMENT_PROVIDERS)
  provider!: MemberPaymentProvider;

  @ApiPropertyOptional({ description: 'Mobile money transaction ID, bank reference, etc.' })
  @IsOptional()
  @IsString()
  reference?: string;
}

export class MemberPaymentMethodResponseDto {
  @ApiProperty({ enum: MEMBER_PAYMENT_PROVIDERS })
  id!: MemberPaymentProvider;

  @ApiProperty({ enum: ['mobile_money', 'bank_transfer'] })
  backendMethod!: string;

  @ApiProperty({ description: 'Display-only processing fee in whole RWF.' })
  fee!: number;

  @ApiPropertyOptional({ nullable: true, description: 'Masked linked account hint when applicable.' })
  linkedAccountHint!: string | null;
}

export class MemberPaymentMethodsResponseDto {
  @ApiProperty({ type: [MemberPaymentMethodResponseDto] })
  methods!: MemberPaymentMethodResponseDto[];
}
