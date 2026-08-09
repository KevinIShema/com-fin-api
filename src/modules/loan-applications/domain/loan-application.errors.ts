export class LoanApplicationNotFoundError extends Error {
  constructor() {
    super('Loan application not found.');
    this.name = 'LoanApplicationNotFoundError';
  }
}

export class LoanApplicationNotPendingError extends Error {
  constructor(status: string) {
    super(`Loan application has already been decided (status: ${status}) and cannot be approved or rejected again.`);
    this.name = 'LoanApplicationNotPendingError';
  }
}

/**
 * MVP simplification (see the build plan's "one active loan per membership"
 * decision): the member_loan Account is shared per-membership, not per-loan,
 * so a second concurrent loan would make "this loan's outstanding balance"
 * unanswerable from the ledger alone. Supporting concurrent loans needs
 * per-loan sub-accounts — deliberately out of scope for this pass.
 */
export class MemberAlreadyHasOutstandingLoanError extends Error {
  constructor() {
    super('This member already has an outstanding loan — only one active loan per member is supported.');
    this.name = 'MemberAlreadyHasOutstandingLoanError';
  }
}

/**
 * Only a plain member can submit a loan application on their own behalf — the
 * membershipId is always taken from the caller's own tenant context, never a
 * request body (see LoanApplicationsService.create). Organisation staff
 * (org_admin/treasurer/secretary) are identified by an OrganisationStaff row,
 * not a Membership row, so there is no membershipId of theirs to attach a
 * loan application to; unlike PaymentClaim, there is no officer-submitted
 * path for loans (staff only review — comment/approve/reject).
 */
export class StaffCannotSubmitLoanApplicationError extends Error {
  constructor() {
    super('Only a member may submit a loan application, on their own behalf.');
    this.name = 'StaffCannotSubmitLoanApplicationError';
  }
}
