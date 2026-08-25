import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, Min } from 'class-validator';

/** Platform-staff-only — see OrganisationsController.updateTenantLimits(). */
export class UpdateTenantLimitsDto {
  @ApiPropertyOptional({ description: 'Advisory cap on active member count. Omit/null = unlimited.', minimum: 1, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxMembers?: number | null;

  @ApiPropertyOptional({ description: 'Advisory cap on monthly transaction volume, in whole RWF. Omit/null = unlimited.', minimum: 1, nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  maxMonthlyVolume?: number | null;
}
