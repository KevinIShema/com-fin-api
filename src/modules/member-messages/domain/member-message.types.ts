export type MemberMessageStatus = 'pending' | 'resolved' | 'dismissed';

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
  resolutionNote: string | null;
  createdAt: Date;
  updatedAt: Date;
}
