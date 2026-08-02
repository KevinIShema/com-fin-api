export type LoanApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface LoanApplicationRecord {
  id: string;
  orgId: string;
  membershipId: string;
  requestedAmount: bigint;
  purpose: string;
  status: LoanApplicationStatus;
  decisionReason: string | null;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  resultingTransactionId: string | null;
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
