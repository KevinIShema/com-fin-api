export class InvalidCredentialsError extends Error {
  constructor() {
    super('Invalid credentials.');
    this.name = 'InvalidCredentialsError';
  }
}

export class EmailOrPhoneRequiredError extends Error {
  constructor() {
    super('At least one of email or phone is required.');
    this.name = 'EmailOrPhoneRequiredError';
  }
}

export class AccountAlreadyExistsError extends Error {
  constructor() {
    super('An account with this email or phone already exists.');
    this.name = 'AccountAlreadyExistsError';
  }
}

export class AccountNotActiveError extends Error {
  constructor(status: string) {
    super(`Account is ${status}, not active.`);
    this.name = 'AccountNotActiveError';
  }
}

export class NoActiveMembershipError extends Error {
  constructor() {
    super('No active membership found for this organisation.');
    this.name = 'NoActiveMembershipError';
  }
}

export class StaffMustUseEmailError extends Error {
  constructor() {
    super('Platform and organisation staff must sign in with their email address, not a phone number.');
    this.name = 'StaffMustUseEmailError';
  }
}

export class EmailOrPhoneAlreadyInUseError extends Error {
  constructor() {
    super('This email or phone number is already in use by another account.');
    this.name = 'EmailOrPhoneAlreadyInUseError';
  }
}

export class InvalidOrExpiredResetCodeError extends Error {
  constructor() {
    // Deliberately generic — never reveals whether the identifier didn't
    // match an account, the code was wrong, or the code expired (each of
    // those distinguished responses is an account-enumeration/brute-force
    // side channel).
    super('Invalid or expired verification code.');
    this.name = 'InvalidOrExpiredResetCodeError';
  }
}

export class MemberCodeNotFoundError extends Error {
  constructor() {
    super('No account found with this member code.');
    this.name = 'MemberCodeNotFoundError';
  }
}

export class AccountAlreadyClaimedError extends Error {
  constructor() {
    super('This account has already been claimed and activated.');
    this.name = 'AccountAlreadyClaimedError';
  }
}
