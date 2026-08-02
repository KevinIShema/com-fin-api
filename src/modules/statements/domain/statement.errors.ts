export class StatementAccessDeniedError extends Error {
  constructor() {
    super('A member may only generate a statement for their own membership.');
    this.name = 'StatementAccessDeniedError';
  }
}
