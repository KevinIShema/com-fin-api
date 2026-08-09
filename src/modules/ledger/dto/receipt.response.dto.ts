import { ApiProperty } from '@nestjs/swagger';

export class ReceiptResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ enum: ['transaction_receipt', 'statement'] })
  receiptType!: string;

  @ApiProperty({ format: 'uuid', nullable: true })
  transactionId!: string | null;

  @ApiProperty()
  receiptNumber!: string;

  @ApiProperty({ format: 'uuid' })
  issuedToMembershipId!: string;

  @ApiProperty({ nullable: true })
  periodStart!: Date | null;

  @ApiProperty({ nullable: true })
  periodEnd!: Date | null;

  @ApiProperty({ nullable: true })
  storageRef!: string | null;

  @ApiProperty()
  issuedAt!: Date;
}

export class ReceiptListResponseDto {
  @ApiProperty({ type: [ReceiptResponseDto] })
  data!: ReceiptResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
