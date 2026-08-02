import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, IsUUID, Min } from 'class-validator';

const PAYMENT_METHODS = ['cash', 'mobile_money', 'bank_transfer', 'other'];

export class RecordContributionDto {
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  membershipId!: string;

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

  @ApiPropertyOptional({ description: "The member's own message describing what they paid." })
  @IsOptional()
  @IsString()
  notes?: string;
}
