export type LoanApplicationStatus =
  | 'pending'
  | 'under_review'
  | 'approved'
  | 'disbursed'
  | 'rejected'
  | 'expired';

export type VoteDecision = 'approve' | 'reject';

export interface LoanApplicationRecord {
  id: string;
  orgId: string;
  membershipId: string;
  requestedAmount: bigint;
  purpose: string;
  /** Annual percentage, e.g. 5.00 for 5%. Null on applications submitted before Stage 2. */
  interestRate: number | null;
  termMonths: number | null;
  status: LoanApplicationStatus;
  decisionReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  /** Snapshotted at first vote — approve votes needed to reach 'approved'. */
  requiredApprovals: number | null;
  /** Snapshotted at first vote — active staff eligible to vote at that moment. */
  eligibleVoterCount: number | null;
  resultingTransactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoanApplicationVoteRecord {
  id: string;
  orgId: string;
  applicationId: string;
  voterUserId: string;
  decision: VoteDecision;
  note: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface LoanApplicationCommentRecord {
  id: string;
  orgId: string;
  loanApplicationId: string;
  authorUserId: string;
  body: string;
  createdAt: Date;
}
