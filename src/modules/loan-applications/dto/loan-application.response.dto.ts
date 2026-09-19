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

  @ApiProperty({ enum: ['pending', 'under_review', 'approved', 'disbursed', 'rejected', 'expired'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true, description: 'Approve votes needed to reach "approved" — set once a committee vote has started.' })
  requiredApprovals!: number | null;

  @ApiPropertyOptional({ nullable: true })
  eligibleVoterCount!: number | null;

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

/**
 * Soft-warning-only — like LoanCreditSummaryResponseDto, never an automated
 * approve/reject gate. `passed: false` just means staff (or, via the member
 * eligibility endpoint, the applicant) should see this signal; it never
 * blocks submission or a decision.
 */
export class LoanEligibilitySignalResponseDto {
  @ApiProperty({ enum: ['min_savings_balance', 'min_membership_duration', 'max_loan_multiple_of_savings', 'no_overdue_installment'] })
  type!: string;

  @ApiProperty()
  passed!: boolean;

  @ApiPropertyOptional() minBalance?: number;
  @ApiPropertyOptional() currentBalance?: number;
  @ApiPropertyOptional() minDays?: number;
  @ApiPropertyOptional() currentDays?: number;
  @ApiPropertyOptional() multiple?: number;
  @ApiPropertyOptional() maxRecommendedAmount?: number;
  @ApiPropertyOptional() overdueDays?: number;
  @ApiPropertyOptional() blockAfterDays?: number;
}

export class LoanEligibilityResponseDto {
  @ApiProperty({ type: [LoanEligibilitySignalResponseDto] })
  signals!: LoanEligibilitySignalResponseDto[];

  @ApiPropertyOptional({ nullable: true, description: 'From the max_loan_multiple_of_savings rule, if configured.' })
  maxRecommendedAmount!: number | null;
}

export class LoanVoterResponseDto {
  @ApiProperty({ format: 'uuid' })
  voterUserId!: string;

  @ApiProperty({ enum: ['approve', 'reject'] })
  decision!: string;

  @ApiPropertyOptional({ nullable: true })
  note!: string | null;

  @ApiProperty()
  at!: Date;
}

export class LoanVoteStateResponseDto {
  @ApiProperty({ enum: ['single', 'quorum', 'unanimous'] })
  mode!: string;

  @ApiPropertyOptional({ nullable: true })
  requiredApprovals!: number | null;

  @ApiPropertyOptional({ nullable: true })
  eligibleVoterCount!: number | null;

  @ApiProperty()
  approvals!: number;

  @ApiProperty()
  rejections!: number;

  @ApiPropertyOptional({ nullable: true, enum: ['approve', 'reject'], description: "The requesting staff member's own vote." })
  myVote!: string | null;

  @ApiProperty({ type: [LoanVoterResponseDto], description: 'Per-voter detail. Empty for borrowers — they see counts only.' })
  voters!: LoanVoterResponseDto[];
}

export class IssuedLoanInstallmentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ description: 'Whole RWF.' })
  amount!: number;

  @ApiProperty({ description: 'Whole RWF.' })
  paidAmount!: number;

  @ApiProperty({ description: 'Whole RWF.' })
  remainingAmount!: number;

  @ApiPropertyOptional({ nullable: true })
  dueDate!: string | null;

  @ApiProperty({ enum: ['pending', 'overdue', 'paid', 'waived'] })
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  description!: string | null;
}

export class IssuedLoanRepaymentResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ description: 'Whole RWF.' })
  amount!: number;

  @ApiProperty()
  method!: string;

  @ApiPropertyOptional({ nullable: true })
  reference!: string | null;

  @ApiProperty({ enum: ['pending', 'verified', 'rejected'] })
  status!: string;

  @ApiProperty()
  recordedAt!: Date;

  @ApiPropertyOptional({ nullable: true })
  verifiedAt!: Date | null;
}

export class IssuedLoanStatusResponseDto {
  @ApiProperty({ description: 'Whole RWF actually paid out to the member.' })
  disbursedAmount!: number;

  @ApiPropertyOptional({ nullable: true })
  disbursedAt!: Date | null;

  @ApiPropertyOptional({ nullable: true })
  interestRate!: number | null;

  @ApiPropertyOptional({ nullable: true })
  termMonths!: number | null;

  @ApiProperty({ description: 'Whole RWF — principal plus scheduled profit across all installments.' })
  totalDue!: number;

  @ApiProperty({ description: 'Whole RWF applied to installments so far.' })
  totalRepaid!: number;

  @ApiProperty({ description: 'Whole RWF still owed on the installment schedule (excludes waived).' })
  remainingAmount!: number;

  @ApiPropertyOptional({ nullable: true })
  nextDueDate!: string | null;

  @ApiProperty()
  overdueInstallmentsCount!: number;

  @ApiPropertyOptional({ nullable: true })
  loanAccountNumber!: string | null;

  @ApiProperty({ description: 'Whole RWF outstanding on the member loan ledger account.' })
  loanAccountBalance!: number;

  @ApiProperty({ type: [IssuedLoanInstallmentResponseDto] })
  installments!: IssuedLoanInstallmentResponseDto[];

  @ApiProperty({ type: [IssuedLoanRepaymentResponseDto] })
  repayments!: IssuedLoanRepaymentResponseDto[];
}

export class LoanApplicationDetailResponseDto extends LoanApplicationSummaryResponseDto {
  @ApiProperty({ type: [LoanApplicationCommentResponseDto] })
  comments!: LoanApplicationCommentResponseDto[];

  @ApiProperty({ type: LoanCreditSummaryResponseDto })
  creditSummary!: LoanCreditSummaryResponseDto;

  @ApiProperty({ type: LoanEligibilityResponseDto })
  eligibility!: LoanEligibilityResponseDto;

  @ApiProperty({ type: LoanVoteStateResponseDto })
  voteState!: LoanVoteStateResponseDto;

  @ApiPropertyOptional({
    nullable: true,
    type: IssuedLoanStatusResponseDto,
    description: 'Present once the loan has been issued (approved/disbursed) and installments exist.',
  })
  issuedLoan!: IssuedLoanStatusResponseDto | null;
}
