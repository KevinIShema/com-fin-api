export class PlatformStaffFullNameRequiredError extends Error {
  constructor() {
    super('No existing account matches that identifier — provide a full name to create one.');
    this.name = 'PlatformStaffFullNameRequiredError';
  }
}

export class PlatformStaffIdentifierMustBeEmailError extends Error {
  constructor() {
    super('A brand-new platform staff account needs an email as the identifier — platform staff sign in with email, never a phone number.');
    this.name = 'PlatformStaffIdentifierMustBeEmailError';
  }
}

export class PlatformStaffNotFoundError extends Error {
  constructor() {
    super('This user does not have platform-staff access.');
    this.name = 'PlatformStaffNotFoundError';
  }
}

export class InvalidPlatformRoleKeyError extends Error {
  constructor(roleKey: string) {
    super(`"${roleKey}" is not a valid platform role.`);
    this.name = 'InvalidPlatformRoleKeyError';
  }
}

export class PlatformStaffEmailRequiredError extends Error {
  constructor() {
    super('This account has no email on file — platform staff must sign in with email, not a phone number. Add an email before granting platform access.');
    this.name = 'PlatformStaffEmailRequiredError';
  }
}
