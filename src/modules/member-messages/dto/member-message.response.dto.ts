import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

export class MemberMessageReplyResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  authorUserId!: string;

  @ApiProperty()
  authorName!: string;

  @ApiProperty({ description: 'True when authored by org staff (org_admin/treasurer/secretary).' })
  isStaffReply!: boolean;

  @ApiProperty()
  message!: string;

  @ApiProperty()
  createdAt!: Date;
}

export class MemberMessageResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  meetingId!: string | null;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ enum: ['pending', 'resolved', 'dismissed'] })
  status!: string;

  @ApiProperty({ format: 'uuid' })
  submittedByUserId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  resolvedByUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  resolvedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty({ type: [MemberMessageReplyResponseDto] })
  replies!: MemberMessageReplyResponseDto[];

  @ApiProperty({ description: "True when the thread's most recent activity was from the member — the ball is in staff's court." })
  awaitingStaffReply!: boolean;
}

export class MemberMessageListItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty({ format: 'uuid' })
  membershipId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  meetingId!: string | null;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  body!: string;

  @ApiProperty({ enum: ['pending', 'resolved', 'dismissed'] })
  status!: string;

  @ApiProperty({ format: 'uuid' })
  submittedByUserId!: string;

  @ApiPropertyOptional({ format: 'uuid', nullable: true })
  resolvedByUserId!: string | null;

  @ApiPropertyOptional({ nullable: true })
  resolvedAt!: Date | null;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty()
  replyCount!: number;

  @ApiProperty()
  awaitingStaffReply!: boolean;
}

export class MemberMessageListResponseDto {
  @ApiProperty({ type: [MemberMessageListItemResponseDto] })
  data!: MemberMessageListItemResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
