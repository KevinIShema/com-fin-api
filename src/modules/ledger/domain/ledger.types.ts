export type AccountType =
  | 'member_savings'
  | 'rotation_pool'
  | 'organisation_cash'
  | 'organisation_fee_income'
  | 'member_loan';

export type NormalBalanceSide = 'debit' | 'credit';

export type TransactionType =
  | 'contribution'
  | 'rotation_payout'
  | 'fee'
  | 'correction'
  | 'manual_adjustment'
  | 'loan_disbursement'
  | 'loan_repayment';

export type EntryDirection = 'debit' | 'credit';

export interface PostingLeg {
  accountId: string;
  direction: EntryDirection;
  /** Whole RWF — never a float. Must be > 0. */
  amount: bigint;
}

export interface PostTransactionCommand {
  orgId: string;
  transactionType: TransactionType;
  description?: string;
  idempotencyKey: string;
  initiatedBy: string;
  occurredAt?: Date;
  legs: PostingLeg[];
}

export interface PostedTransaction {
  id: string;
  orgId: string;
  transactionType: TransactionType;
  description: string | null;
  idempotencyKey: string;
  initiatedBy: string;
  occurredAt: Date;
  legs: PostingLeg[];
  /** True when this call returned a pre-existing transaction via idempotency replay. */
  replayed: boolean;
}

/** One leg of a transaction, as seen from a specific account's own entry list — includes enough of the parent transaction for display without a second round-trip. */
export interface LedgerEntryRecord {
  id: string;
  accountId: string;
  direction: EntryDirection;
  amount: bigint;
  createdAt: Date;
  transactionId: string;
  transactionType: TransactionType;
  transactionDescription: string | null;
  occurredAt: Date;
}

export interface TransactionReversalRecord {
  id: string;
  orgId: string;
  originalTransactionId: string;
  reversalTransactionId: string;
  reason: string;
  initiatedByUserId: string;
  createdAt: Date;
}

export interface AccountRecord {
  id: string;
  orgId: string;
  ownerMembershipId: string | null;
  accountType: AccountType;
  normalBalanceSide: NormalBalanceSide;
  currency: string;
  status: 'active' | 'closed';
}
