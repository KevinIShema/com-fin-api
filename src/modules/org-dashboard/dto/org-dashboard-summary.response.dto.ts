import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OrgDashboardSummaryResponseDto {
  @ApiProperty() totalMembers!: number;
  @ApiProperty() activeMembers!: number;
  @ApiProperty() newMembersThisMonth!: number;
  @ApiProperty({ description: 'Net member count change vs. the start of this month.' })
  memberGrowthPercent!: number;
  @ApiProperty({ description: 'Whole RWF.' }) savingsToday!: number;
  @ApiProperty({ description: 'Distinct members with a verified contribution today.' })
  savingsTodayContributorsCount!: number;
  @ApiProperty({ description: 'Whole RWF.' }) savingsThisMonth!: number;
  @ApiProperty({ description: 'This month vs. last month over the same elapsed number of days.' })
  savingsThisMonthTrendPercent!: number;
  @ApiProperty({ description: 'Whole RWF.' }) savingsTotal!: number;
  @ApiProperty() upcomingMeetingsCount!: number;
  @ApiPropertyOptional({ nullable: true }) nextMeetingAt!: string | null;
  @ApiProperty({ description: '0–100 over the last 3 completed meetings.' }) attendanceRatePercent!: number;
  @ApiProperty() pendingApprovalsCount!: number;
  @ApiProperty() pendingLoanApplicationsCount!: number;
  @ApiProperty() pendingLoanRepaymentsCount!: number;
  @ApiProperty({ description: 'Loan installments due today.' }) repaymentsDueTodayCount!: number;
  @ApiProperty() openObligationsCount!: number;
  @ApiProperty() overdueObligationsCount!: number;

  @ApiProperty({ description: 'Loans that have actually been paid out to members.' })
  loansIssuedCount!: number;

  @ApiProperty({ description: 'Whole RWF disbursed to members (principal).' })
  loansIssuedAmount!: number;

  @ApiProperty({ description: 'Whole RWF still owed on open loan installments.' })
  loansOutstandingAmount!: number;

  @ApiProperty({ description: 'Whole RWF repaid against issued loans so far.' })
  loansRepaidAmount!: number;

  @ApiProperty({ description: 'Issued loans that still have remaining installments.' })
  activeLoansCount!: number;

  @ApiProperty({ description: 'Whole RWF of meeting fines, late fees, and penalties collected.' })
  finesCollectedAmount!: number;

  @ApiProperty({ description: 'Whole RWF of fines still outstanding.' })
  finesOutstandingAmount!: number;

  @ApiPropertyOptional({ nullable: true, description: 'Latest loan application, comment, or repayment activity.' })
  latestLoanActivityAt!: string | null;
}
