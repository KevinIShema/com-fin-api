import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

const PAYMENT_METHODS = ['cash', 'mobile_money', 'bank_transfer', 'other'];

/**
 * Same shape as RecordContributionDto minus `membershipId` — a member claiming
 * their own contribution never supplies it; the controller resolves it from
 * the caller's own tenant context (@CurrentOrg()), never the request body.
 */
export class ClaimContributionDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  contributionScheduleId?: string;

  @ApiProperty({ description: 'Whole RWF.', example: 5000 })
  @IsInt()
  @Min(1)
  amount!: number;

  @ApiProperty({ enum: PAYMENT_METHODS })
  @IsIn(PAYMENT_METHODS)
  method!: string;

  @ApiPropertyOptional({ description: 'Mobile money transaction ID, receipt #, etc.' })
  @IsOptional()
  @IsString()
  reference?: string;

  @ApiPropertyOptional({ description: 'A message describing what you paid, for the reviewer.' })
  @IsOptional()
  @IsString()
  notes?: string;
}
