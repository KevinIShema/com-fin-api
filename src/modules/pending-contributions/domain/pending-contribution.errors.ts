export class PaymentClaimNotFoundError extends Error {
  constructor() {
    super('Pending contribution not found.');
    this.name = 'PaymentClaimNotFoundError';
  }
}

export class PaymentClaimNotPendingError extends Error {
  constructor(status: string) {
    super(`Pending contribution has already been decided (status: ${status}) and cannot be verified or rejected again.`);
    this.name = 'PaymentClaimNotPendingError';
  }
}

/** A member attempted to record a claim against a membershipId other than their own. */
export class ClaimMembershipMismatchError extends Error {
  constructor() {
    super('A member may only submit a contribution claim for their own membership.');
    this.name = 'ClaimMembershipMismatchError';
  }
}
