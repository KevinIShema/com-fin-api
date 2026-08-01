export class OrganisationNotFoundError extends Error {
  constructor() {
    super('Organisation not found.');
    this.name = 'OrganisationNotFoundError';
  }
}

export class InvalidOrganisationTransitionError extends Error {
  constructor(from: string, to: string) {
    super(`Cannot transition organisation from "${from}" to "${to}".`);
    this.name = 'InvalidOrganisationTransitionError';
  }
}

export class OrganisationAccessDeniedError extends Error {
  constructor() {
    super('You do not have access to this organisation.');
    this.name = 'OrganisationAccessDeniedError';
  }
}

export class FoundingAdminAlreadyExistsError extends Error {
  constructor() {
    super('An account with this email or phone already exists — use the memberships invite endpoint instead.');
    this.name = 'FoundingAdminAlreadyExistsError';
  }
}
