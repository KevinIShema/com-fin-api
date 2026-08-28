export type EnquiryStatus = 'open' | 'resolved';

export interface EnquiryReplyRecord {
  id: string;
  enquiryId: string;
  authorUserId: string;
  authorName: string;
  isStaffReply: boolean;
  message: string;
  createdAt: Date;
}

export interface EnquiryRecord {
  id: string;
  orgId: string;
  orgName: string;
  submittedByUserId: string;
  submittedByName: string;
  subject: string;
  message: string;
  status: EnquiryStatus;
  createdAt: Date;
  updatedAt: Date;
  replies: EnquiryReplyRecord[];
  /** True when the most recent activity in the thread was from the org (or it has no replies yet) — the ball is in platform staff's court. */
  awaitingStaffReply: boolean;
}

export interface EnquiryListItemRecord {
  id: string;
  orgId: string;
  orgName: string;
  submittedByName: string;
  subject: string;
  status: EnquiryStatus;
  replyCount: number;
  createdAt: Date;
  updatedAt: Date;
  awaitingStaffReply: boolean;
}
