import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ObligationResponseDto } from '../../obligations/dto/obligation.dto';

export class MemberLoanSummaryResponseDto {
  @ApiProperty() hasActiveLoan!: boolean;
  @ApiPropertyOptional({ nullable: true }) loanApplicationId!: string | null;
  @ApiPropertyOptional({ nullable: true, description: "Most recent application still awaiting a staff decision, if any." })
  pendingApplicationId!: string | null;
  @ApiProperty() principal!: number;
  @ApiProperty() outstandingBalance!: number;
  @ApiPropertyOptional({ nullable: true }) interestRate!: number | null;
  @ApiPropertyOptional({ nullable: true }) termMonths!: number | null;
  @ApiPropertyOptional({ type: ObligationResponseDto, nullable: true }) nextInstallment!: ObligationResponseDto | null;
  @ApiProperty() openInstallmentsCount!: number;
  @ApiProperty() openFinesCount!: number;
  @ApiProperty() openFinesTotal!: number;
}
