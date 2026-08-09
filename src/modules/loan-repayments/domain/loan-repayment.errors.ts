export class LoanRepaymentNotFoundError extends Error {
  constructor() {
    super('Loan repayment not found.');
    this.name = 'LoanRepaymentNotFoundError';
  }
}

export class LoanRepaymentNotPendingError extends Error {
  constructor(status: string) {
    super(`Loan repayment has already been decided (status: ${status}) and cannot be verified or rejected again.`);
    this.name = 'LoanRepaymentNotPendingError';
  }
}

/** A member attempted to record a repayment against a membershipId other than their own. */
export class RepaymentMembershipMismatchError extends Error {
  constructor() {
    super('A member may only submit a loan repayment for their own membership.');
    this.name = 'RepaymentMembershipMismatchError';
  }
}

/** The referenced loan_application either doesn't exist, isn't owned by this membership, or was never approved (so there's no member_loan balance to repay). */
export class LoanApplicationNotRepayableError extends Error {
  constructor() {
    super('This loan application is not an approved, outstanding loan.');
    this.name = 'LoanApplicationNotRepayableError';
  }
}
