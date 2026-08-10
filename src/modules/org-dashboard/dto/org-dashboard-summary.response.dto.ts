import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class OrgDashboardSummaryResponseDto {
  @ApiProperty() totalMembers!: number;
  @ApiProperty() activeMembers!: number;
  @ApiProperty() newMembersThisMonth!: number;
  @ApiProperty({ description: 'Whole RWF.' }) savingsToday!: number;
  @ApiProperty({ description: 'Whole RWF.' }) savingsThisMonth!: number;
  @ApiProperty({ description: 'Whole RWF.' }) savingsTotal!: number;
  @ApiProperty() upcomingMeetingsCount!: number;
  @ApiPropertyOptional({ nullable: true }) nextMeetingAt!: string | null;
  @ApiProperty({ description: '0–100 over the last 3 completed meetings.' }) attendanceRatePercent!: number;
  @ApiProperty() pendingApprovalsCount!: number;
  @ApiProperty() pendingLoanApplicationsCount!: number;
  @ApiProperty() pendingLoanRepaymentsCount!: number;
  @ApiProperty() openObligationsCount!: number;
  @ApiProperty() overdueObligationsCount!: number;
}
