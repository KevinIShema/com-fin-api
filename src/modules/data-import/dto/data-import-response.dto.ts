import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class ImportRowErrorDto {
  @ApiProperty({ example: 2 })
  rowNumber!: number;

  @ApiPropertyOptional({ example: 'Mukamana Chantal' })
  fullName?: string;

  @ApiProperty({ example: 'phone' })
  field!: string;

  @ApiProperty({ example: 'Phone number is already in use by another user.' })
  message!: string;
}

export class ImportPreviewRowDto {
  @ApiProperty({ example: 1 })
  rowNumber!: number;

  @ApiProperty({ example: 'Mukamana Chantal' })
  fullName!: string;

  @ApiPropertyOptional({ example: '+250788123456', nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ example: 'mukamana@example.com', nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ example: 'Group A', nullable: true })
  groupName!: string | null;

  @ApiProperty({ example: 50000 })
  openingShares!: number;

  @ApiProperty({ enum: ['valid', 'warning', 'error'], example: 'valid' })
  status!: 'valid' | 'warning' | 'error';

  @ApiProperty({ type: [String], example: ['No phone or email provided. An unclaimed offline account will be created.'] })
  warnings!: string[];

  @ApiProperty({ type: [String], example: [] })
  errors!: string[];
}

export class ImportPreviewResponseDto {
  @ApiProperty({ example: 25 })
  totalRows!: number;

  @ApiProperty({ example: 24 })
  validRows!: number;

  @ApiProperty({ example: 1 })
  invalidRows!: number;

  @ApiProperty({ example: 1250000, description: 'Sum of opening shares across all valid rows (in RWF)' })
  totalOpeningBalance!: number;

  @ApiProperty({ type: [ImportRowErrorDto] })
  errors!: ImportRowErrorDto[];

  @ApiProperty({ type: [ImportPreviewRowDto] })
  previewRows!: ImportPreviewRowDto[];
}

export class ImportedMemberSummaryDto {
  @ApiProperty({ format: 'uuid' })
  memberId!: string;

  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ example: 'Mukamana Chantal' })
  fullName!: string;

  @ApiProperty({ example: 'CF-7K3P9M', description: 'Unique identity code used to claim account offline' })
  memberCode!: string;

  @ApiProperty({ example: '1048291038', description: 'Standard 10-digit savings ledger account number' })
  accountNumber!: string;

  @ApiProperty({ example: 50000 })
  openingShares!: number;

  @ApiProperty({ enum: ['active', 'unclaimed'], example: 'unclaimed' })
  status!: string;

  @ApiPropertyOptional({ example: '+250788123456', nullable: true })
  phone?: string | null;

  @ApiPropertyOptional({ example: 'mukamana@example.com', nullable: true })
  email?: string | null;
}

export class ImportExecuteResponseDto {
  @ApiProperty({ example: 25 })
  importedCount!: number;

  @ApiProperty({ example: 1250000, description: 'Total opening balance credited to members and debited to cash' })
  totalOpeningBalance!: number;

  @ApiPropertyOptional({ format: 'uuid', nullable: true, description: 'Resulting double-entry transaction ID' })
  transactionId?: string | null;

  @ApiProperty({ type: [ImportedMemberSummaryDto] })
  members!: ImportedMemberSummaryDto[];
}
