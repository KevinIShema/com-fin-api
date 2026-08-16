export type ObligationType = 'meeting_fine' | 'loan_installment' | 'contribution_penalty' | 'late_fee';
export type ObligationStatus = 'pending' | 'overdue' | 'paid' | 'waived';

export interface MemberObligationRecord {
  id: string;
  orgId: string;
  membershipId: string;
  obligationType: ObligationType;
  sourceType: string;
  sourceId: string | null;
  amount: bigint;
  paidAmount: bigint;
  dueDate: Date | null;
  status: ObligationStatus;
  description: string | null;
  policySnapshot: Record<string, unknown> | null;
  paidTransactionId: string | null;
  waivedByUserId: string | null;
  waivedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateObligationInput {
  membershipId: string;
  obligationType: ObligationType;
  sourceType: string;
  sourceId?: string;
  amount: number;
  dueDate?: Date;
  description?: string;
  policySnapshot?: Record<string, unknown>;
}
