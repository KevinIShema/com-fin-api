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
