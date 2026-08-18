export class MembershipNotFoundError extends Error {
  constructor() {
    super('Membership not found.');
    this.name = 'MembershipNotFoundError';
  }
}

export class MemberIdentifierNotFoundError extends Error {
  constructor() {
    super('No existing platform account matches that email or phone — use the register endpoint for a brand-new person.');
    this.name = 'MemberIdentifierNotFoundError';
  }
}

export class MemberIdentifierAlreadyInUseError extends Error {
  constructor() {
    super('An account with this email or phone already exists — use the invite endpoint instead.');
    this.name = 'MemberIdentifierAlreadyInUseError';
  }
}

export class MembershipAlreadyExistsError extends Error {
  constructor() {
    super('This person is already a member of this organisation.');
    this.name = 'MembershipAlreadyExistsError';
  }
}

export class InvalidRoleKeyError extends Error {
  constructor(roleKey: string) {
    super(`"${roleKey}" is not a valid organisation role.`);
    this.name = 'InvalidRoleKeyError';
  }
}

export class StaffAlreadyAssignedElsewhereError extends Error {
  constructor() {
    super(
      'This account is already staff at another organisation — a person can only be staff at one organisation. ' +
        'Use a different email to create a separate staff account there, or invite them as a plain member instead.',
    );
    this.name = 'StaffAlreadyAssignedElsewhereError';
  }
}

export class StaffEmailRequiredError extends Error {
  constructor() {
    super('An email address is required for organisation staff (org_admin/treasurer/secretary) — they sign in with email, not phone.');
    this.name = 'StaffEmailRequiredError';
  }
}

export class MembershipInviteAlreadyPendingError extends Error {
  constructor() {
    super('This person already has a pending invite to this organisation.');
    this.name = 'MembershipInviteAlreadyPendingError';
  }
}

export class MembershipInviteNotFoundError extends Error {
  constructor() {
    super('Invite not found.');
    this.name = 'MembershipInviteNotFoundError';
  }
}

export class MembershipInviteExpiredError extends Error {
  constructor() {
    super('This invite has expired — ask the organisation to send a new one.');
    this.name = 'MembershipInviteExpiredError';
  }
}

export class TermsNotAgreedError extends Error {
  constructor() {
    super('You must agree to the terms and conditions to accept this invite.');
    this.name = 'TermsNotAgreedError';
  }
}
