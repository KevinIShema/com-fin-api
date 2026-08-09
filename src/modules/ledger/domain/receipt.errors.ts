export class ReceiptNotFoundError extends Error {
  constructor() {
    super('Receipt not found.');
    this.name = 'ReceiptNotFoundError';
  }
}

export class TransactionNotFoundError extends Error {
  constructor() {
    super('Transaction not found.');
    this.name = 'TransactionNotFoundError';
  }
}
