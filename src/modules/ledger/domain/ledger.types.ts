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
  | 'loan_repayment'
  | 'opening_balance';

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

export interface TransactionRecord {
  id: string;
  orgId: string;
  transactionType: string;
  description: string | null;
  idempotencyKey: string;
  initiatedBy: string;
  occurredAt: Date;
  createdAt: Date;
}

export interface LedgerEntryRecord {
  id: string;
  orgId: string;
  transactionId: string;
  accountId: string;
  direction: EntryDirection;
  amount: bigint;
  createdAt: Date;
  occurredAt: Date;
  transactionType: string;
  transactionDescription: string | null;
}

export interface AccountRecord {
  id: string;
  accountNumber: string;
  orgId: string;
  ownerMembershipId: string | null;
  accountType: AccountType;
  normalBalanceSide: NormalBalanceSide;
  currency: string;
  status: 'active' | 'closed';
  createdAt?: Date;
  updatedAt?: Date;
}
