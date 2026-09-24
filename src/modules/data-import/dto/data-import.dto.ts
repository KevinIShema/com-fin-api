import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsNumber, IsOptional, IsString, Min, ValidateNested } from 'class-validator';

export class ImportMemberRowDto {
  @ApiProperty({ example: 'Mukamana Chantal', description: 'Full name of the member' })
  @IsString()
  fullName!: string;

  @ApiPropertyOptional({ example: '+250788123456', description: 'Phone number (optional for offline members)' })
  @IsOptional()
  @IsString()
  phone?: string;

  @ApiPropertyOptional({ example: 'mukamana@example.com', description: 'Email address (optional for offline members)' })
  @IsOptional()
  @IsString()
  email?: string;

  @ApiPropertyOptional({ example: '1198570023456789', description: 'National ID or passport number' })
  @IsOptional()
  @IsString()
  nationalId?: string;

  @ApiPropertyOptional({ example: 'MEM-001', description: 'Existing member or passbook number from previous paper ledger' })
  @IsOptional()
  @IsString()
  legacyMemberNumber?: string;

  @ApiPropertyOptional({ example: 50000, description: 'Initial shares/savings balance in whole RWF', default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  openingShares?: number;

  @ApiPropertyOptional({ example: 'Group A', description: 'Optional sub-group to assign this member to' })
  @IsOptional()
  @IsString()
  groupName?: string;
}

export class PreviewImportDto {
  @ApiPropertyOptional({ type: [ImportMemberRowDto], description: 'Parsed rows to validate' })
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportMemberRowDto)
  rows?: ImportMemberRowDto[];

  @ApiPropertyOptional({ description: 'Raw CSV text to parse and validate if not sending pre-parsed rows' })
  @IsOptional()
  @IsString()
  csvContent?: string;
}

export class ExecuteImportDto {
  @ApiProperty({ type: [ImportMemberRowDto], description: 'Validated rows to import' })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ImportMemberRowDto)
  rows!: ImportMemberRowDto[];

  @ApiPropertyOptional({ description: 'Optional idempotency key to prevent double posting opening balance' })
  @IsOptional()
  @IsString()
  idempotencyKey?: string;
}
