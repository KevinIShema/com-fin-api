export type LoanRepaymentStatus = 'pending' | 'verified' | 'rejected';
export type LoanRepaymentMethod = 'cash' | 'mobile_money' | 'bank_transfer' | 'other';

/** Mirrors the `loan_repayment` row shape — see schema.prisma's own field names. */
export interface LoanRepaymentRecord {
  id: string;
  orgId: string;
  loanApplicationId: string;
  membershipId: string;
  amount: bigint;
  method: LoanRepaymentMethod;
  reference: string | null;
  notes: string | null;
  idempotencyKey: string | null;
  status: LoanRepaymentStatus;
  submittedByUserId: string;
  reviewedByUserId: string | null;
  reviewedAt: Date | null;
  rejectionReason: string | null;
  resultingTransactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
