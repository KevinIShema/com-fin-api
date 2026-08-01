export class PlatformStaffIdentifierNotFoundError extends Error {
  constructor() {
    super('No existing platform account matches that email or phone.');
    this.name = 'PlatformStaffIdentifierNotFoundError';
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
