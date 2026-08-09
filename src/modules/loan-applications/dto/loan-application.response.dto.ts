import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class LoanApplicationSummaryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiProperty({ description: 'Whole RWF.' })
  requestedAmount!: number;

  @ApiProperty()
  purpose!: string;

  @ApiPropertyOptional({ nullable: true, description: 'Annual percentage, e.g. 5 for 5%.' })
  interestRate!: number | null;

  @ApiPropertyOptional({ nullable: true })
  termMonths!: number | null;

  @ApiProperty({ enum: ['pending', 'approved', 'rejected'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  decisionReason!: string | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  reviewedBy!: string | null;

  @ApiPropertyOptional({ nullable: true })
  reviewedAt!: Date | null;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  transactionId!: string | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class LoanApplicationListResponseDto {
  @ApiProperty({ type: [LoanApplicationSummaryResponseDto] })
  data!: LoanApplicationSummaryResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}

export class LoanApplicationCommentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  authorUserId!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty()
  createdAt!: Date;
}

/**
 * Informational only — never an automated approve/reject gate (per the user's
 * explicit direction). Staff always makes the actual call; this just saves
 * them from having to cross-reference the member's history by hand.
 */
export class LoanCreditSummaryResponseDto {
  @ApiProperty({ description: 'Whole RWF — the member\'s current savings account balance.' })
  savingsBalance!: number;

  @ApiProperty({ description: 'Days since the member joined this organisation.' })
  memberSinceDays!: number;

  @ApiProperty({ description: 'Count of this member\'s previously verified contribution claims.' })
  verifiedContributionsCount!: number;

  @ApiProperty({ description: 'Count of this member\'s previously rejected contribution claims.' })
  rejectedContributionsCount!: number;
}

export class LoanApplicationDetailResponseDto extends LoanApplicationSummaryResponseDto {
  @ApiProperty({ type: [LoanApplicationCommentResponseDto] })
  comments!: LoanApplicationCommentResponseDto[];

  @ApiProperty({ type: LoanCreditSummaryResponseDto })
  creditSummary!: LoanCreditSummaryResponseDto;
}
