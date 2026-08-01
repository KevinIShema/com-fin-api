export class LedgerImbalanceError extends Error {
  constructor(debitTotal: bigint, creditTotal: bigint) {
    super(`Unbalanced transaction: debits=${debitTotal} credits=${creditTotal} — a transaction's legs must sum to zero.`);
    this.name = 'LedgerImbalanceError';
  }
}

export class InvalidPostingLegError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidPostingLegError';
  }
}

export class CrossOrganisationAccountError extends Error {
  constructor(accountId: string) {
    super(`Account ${accountId} does not belong to the transaction's organisation.`);
    this.name = 'CrossOrganisationAccountError';
  }
}
