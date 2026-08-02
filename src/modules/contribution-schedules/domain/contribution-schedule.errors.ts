export class ContributionScheduleNotFoundError extends Error {
  constructor() {
    super('Contribution schedule not found.');
    this.name = 'ContributionScheduleNotFoundError';
  }
}
