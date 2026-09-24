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

  @ApiProperty({ example: 'CF-7K3P9M', required: false })
  memberCode?: string;

  @ApiProperty({ enum: ['active', 'unclaimed', 'suspended'], required: false })
  userStatus?: string;

  @ApiProperty({ example: '1048291038', nullable: true, required: false })
  accountNumber?: string | null;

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

export class MembershipInviteResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  orgName!: string;

  @ApiProperty({ enum: ['org_admin', 'treasurer', 'secretary', 'member'] })
  roleKey!: string;

  @ApiProperty({ nullable: true })
  inviteeFullName!: string | null;

  @ApiProperty({ nullable: true })
  contactEmail!: string | null;

  @ApiProperty({ nullable: true })
  contactPhone!: string | null;

  @ApiProperty({ enum: ['pending', 'accepted', 'expired', 'revoked', 'declined'] })
  status!: string;

  @ApiProperty()
  expiresAt!: Date;

  @ApiProperty({ nullable: true, description: "The organisation's terms & conditions text as it stood when this invite was sent." })
  termsSnapshot!: string | null;

  @ApiProperty({ nullable: true })
  agreedToTermsAt!: Date | null;

  @ApiProperty({ nullable: true })
  acceptedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;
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
  savingsAccountNumber?: string | null;

  @ApiProperty({ nullable: true, format: 'uuid' })
  loanAccountId?: string | null;

  @ApiProperty({ nullable: true })
  loanAccountNumber?: string | null;

  @ApiProperty({ nullable: true })
  balance!: string | null;

  @ApiProperty({ nullable: true, description: 'Outstanding member-loan ledger balance, whole RWF as a decimal string.' })
  loanBalance?: string | null;

  @ApiProperty({ type: [AttendanceResponseDto] })
  recentAttendance!: AttendanceResponseDto[];

  @ApiProperty({ type: [ReceiptResponseDto] })
  documents!: ReceiptResponseDto[];
}
