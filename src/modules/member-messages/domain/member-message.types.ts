export type MemberMessageStatus = 'pending' | 'resolved' | 'dismissed';

export interface MemberMessageReplyRecord {
  id: string;
  memberMessageId: string;
  authorUserId: string;
  authorName: string;
  isStaffReply: boolean;
  message: string;
  createdAt: Date;
}

/** Mirrors the `member_message` row shape — see schema.prisma's own field names. */
export interface MemberMessageRecord {
  id: string;
  orgId: string;
  membershipId: string;
  meetingId: string | null;
  subject: string;
  body: string;
  status: MemberMessageStatus;
  submittedByUserId: string;
  resolvedByUserId: string | null;
  resolvedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  replies: MemberMessageReplyRecord[];
  /** True when the most recent activity in the thread was from the member (or it has no replies yet) — the ball is in staff's court. */
  awaitingStaffReply: boolean;
}

export interface MemberMessageListItemRecord extends Omit<MemberMessageRecord, 'replies'> {
  replyCount: number;
}
