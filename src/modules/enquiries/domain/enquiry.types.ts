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
}
