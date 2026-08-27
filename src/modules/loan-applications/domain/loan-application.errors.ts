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
 * Thrown when the org's loans policy `enforcement.overdueActions` includes a
 * `block_new_loan` tier and the caller has a loan installment overdue by at
 * least that tier's `afterDays` — computed live from `MemberObligation.dueDate`
 * at application time, not from any stored "blocked" flag (see
 * LoanApplicationsService.create()).
 */
export class MemberBlockedFromNewLoansError extends Error {
  constructor(afterDays: number) {
    super(`This member has a loan installment more than ${afterDays} days overdue and is blocked from new loan applications until it is resolved.`);
    this.name = 'MemberBlockedFromNewLoansError';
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

/**
 * Thrown when disbursing a loan would push organisation_cash below zero and
 * the org's loans policy has `approval.allowOverdraft = false` (the default).
 * organisation_cash is the net of verified contributions and repayments in,
 * less prior disbursements out — i.e. the money the group actually holds.
 */
/** castVote() called on an org whose approval.mode is 'single' (no voting). */
export class LoanVotingNotEnabledError extends Error {
  constructor() {
    super('This organisation approves loans with a single approver, not committee votes.');
    this.name = 'LoanVotingNotEnabledError';
  }
}

/** disburse() called before the application reached 'approved'. */
export class LoanNotAwaitingDisbursementError extends Error {
  constructor(status: string) {
    super(`This loan application is "${status}" — it can only be disbursed once the committee has approved it.`);
    this.name = 'LoanNotAwaitingDisbursementError';
  }
}

export class InsufficientOrgFundsError extends Error {
  constructor(availableMinorUnits: bigint, requestedMinorUnits: bigint) {
    super(
      `The organisation does not have enough cash to disburse this loan ` +
        `(available: ${availableMinorUnits}, requested: ${requestedMinorUnits}). ` +
        `Enable "allow lending beyond available cash" in the loan rules to override.`,
    );
    this.name = 'InsufficientOrgFundsError';
  }
}
