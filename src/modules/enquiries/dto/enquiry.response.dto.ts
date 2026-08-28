import { ApiProperty } from '@nestjs/swagger';

export class EnquiryReplyResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  authorUserId!: string;

  @ApiProperty()
  authorName!: string;

  @ApiProperty({ description: 'True when authored by KEBA platform staff.' })
  isStaffReply!: boolean;

  @ApiProperty()
  message!: string;

  @ApiProperty()
  createdAt!: Date;
}

export class EnquiryResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  orgName!: string;

  @ApiProperty({ format: 'uuid' })
  submittedByUserId!: string;

  @ApiProperty()
  submittedByName!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty()
  message!: string;

  @ApiProperty({ enum: ['open', 'resolved'] })
  status!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty({ type: [EnquiryReplyResponseDto] })
  replies!: EnquiryReplyResponseDto[];

  @ApiProperty({ description: "True when the thread's most recent activity was from the org — the ball is in platform staff's court." })
  awaitingStaffReply!: boolean;
}

export class EnquiryListItemResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  orgId!: string;

  @ApiProperty()
  orgName!: string;

  @ApiProperty()
  submittedByName!: string;

  @ApiProperty()
  subject!: string;

  @ApiProperty({ enum: ['open', 'resolved'] })
  status!: string;

  @ApiProperty()
  replyCount!: number;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;

  @ApiProperty()
  awaitingStaffReply!: boolean;
}

export class EnquiryListResponseDto {
  @ApiProperty({ type: [EnquiryListItemResponseDto] })
  data!: EnquiryListItemResponseDto[];

  @ApiProperty()
  page!: number;

  @ApiProperty()
  pageSize!: number;

  @ApiProperty()
  total!: number;
}
