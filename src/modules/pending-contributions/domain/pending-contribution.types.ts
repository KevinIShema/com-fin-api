export type PendingContributionStatus = 'pending' | 'verified' | 'rejected';
export type ContributionPaymentMethod = 'cash' | 'mobile_money' | 'bank_transfer' | 'other';

/** Mirrors the `payment_claim` row shape — see schema.prisma's own field names. */
export interface PaymentClaimRecord {
  id: string;
  orgId: string;
  membershipId: string;
  contributionScheduleId: string | null;
  claimedAmount: bigint;
  method: ContributionPaymentMethod;
  reference: string | null;
  notes: string | null;
  idempotencyKey: string | null;
  status: PendingContributionStatus;
  submittedByUserId: string;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  resultingTransactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
