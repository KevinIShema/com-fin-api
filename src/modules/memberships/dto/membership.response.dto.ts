import { ApiProperty } from '@nestjs/swagger';

export class MembershipSummaryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  userId!: string;

  @ApiProperty({ format: 'uuid' })
  roleId!: string;

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  roleKey!: string;

  @ApiProperty({ enum: ['active', 'suspended', 'left'] })
  status!: string;

  @ApiProperty()
  joinedAt!: Date;

  @ApiProperty({ nullable: true })
  leftAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty()
  fullName!: string;

  @ApiProperty({ nullable: true })
  email!: string | null;

  @ApiProperty({ nullable: true })
  phone!: string | null;

  @ApiProperty()
  orgName!: string;

  @ApiProperty({ nullable: true, format: 'uuid', description: 'null for ungrouped members and for all organisation staff (staff have no group concept).' })
  groupId!: string | null;

  @ApiProperty({ nullable: true })
  groupName!: string | null;

  @ApiProperty({
    required: false,
    description: 'Present only on register when no explicit initialPassword was given — show this once.',
  })
  temporaryPassword?: string;
}

export class MembershipListResponseDto {
  @ApiProperty({ type: [MembershipSummaryResponseDto] })
  data!: MembershipSummaryResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}

class AttendanceResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  meetingId!: string;

  @ApiProperty()
  status!: string;

  @ApiProperty()
  recordedAt!: Date;
}

class ReceiptResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty()
  receiptType!: string;

  @ApiProperty()
  receiptNumber!: string;

  @ApiProperty()
  issuedAt!: Date;

  @ApiProperty({ nullable: true })
  storageRef!: string | null;
}

export class MemberProfileResponseDto {
  @ApiProperty({ type: MembershipSummaryResponseDto })
  membership!: MembershipSummaryResponseDto;

  @ApiProperty({ nullable: true, format: 'uuid' })
  savingsAccountId!: string | null;

  @ApiProperty({ nullable: true })
  balance!: string | null;

  @ApiProperty({ type: [AttendanceResponseDto] })
  recentAttendance!: AttendanceResponseDto[];

  @ApiProperty({ type: [ReceiptResponseDto] })
  documents!: ReceiptResponseDto[];
}
