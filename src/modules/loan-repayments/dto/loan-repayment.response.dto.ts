import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoanRepaymentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  loanApplicationId!: string;

  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiProperty({ description: 'Whole RWF.' })
  amount!: number;

  @ApiProperty({ enum: ['cash', 'mobile_money', 'bank_transfer', 'other'] })
  method!: string;

  @ApiPropertyOptional({ nullable: true })
  reference!: string | null;

  @ApiPropertyOptional({ nullable: true, description: "The member's own message describing what they paid." })
  notes!: string | null;

  @ApiProperty({ enum: ['pending', 'verified', 'rejected'] })
  status!: string;

  @ApiProperty({ format: 'uuid' })
  recordedBy!: string;

  @ApiProperty()
  recordedAt!: Date;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  verifiedBy!: string | null;

  @ApiPropertyOptional({ nullable: true })
  verifiedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  rejectionReason!: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  transactionId!: string | null;
}

export class LoanRepaymentListResponseDto {
  @ApiProperty({ type: [LoanRepaymentResponseDto] })
  data!: LoanRepaymentResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
