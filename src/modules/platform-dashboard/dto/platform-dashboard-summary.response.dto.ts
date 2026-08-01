import { ApiProperty } from '@nestjs/swagger';

export class PlatformDashboardSummaryResponseDto {
  @ApiProperty() totalOrganisations!: number;
  @ApiProperty() activeOrganisations!: number;
  @ApiProperty() suspendedOrganisations!: number;
  @ApiProperty() pendingOrganisations!: number;
  @ApiProperty() newOrganisationsThisMonth!: number;
  @ApiProperty() totalRegisteredUsers!: number;
  @ApiProperty() totalMemberships!: number;
  @ApiProperty() activeMemberships!: number;
  @ApiProperty() totalTransactions!: number;
  @ApiProperty({ description: 'Whole RWF.' }) totalSavingsUnderManagement!: string;
  @ApiProperty() asOf!: string;
}
