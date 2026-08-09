export class RotationEntryNotFoundError extends Error {
  constructor() {
    super('Rotation queue entry not found.');
    this.name = 'RotationEntryNotFoundError';
  }
}

export class EmptyRotationQueueError extends Error {
  constructor() {
    super('No pending rotation entries to advance.');
    this.name = 'EmptyRotationQueueError';
  }
}

export class RotationEntryNotPendingError extends Error {
  constructor(status: string) {
    super(`Rotation entry is ${status}, not pending.`);
    this.name = 'RotationEntryNotPendingError';
  }
}

export class InsufficientRotationPoolError extends Error {
  constructor() {
    super('Rotation pool balance is insufficient for this payout.');
    this.name = 'InsufficientRotationPoolError';
  }
}

export class ContributionScheduleNotFoundError extends Error {
  constructor() {
    super('Contribution schedule not found.');
    this.name = 'ContributionScheduleNotFoundError';
  }
}

export class RotationPausedError extends Error {
  constructor() {
    super('Rotation is paused for this schedule.');
    this.name = 'RotationPausedError';
  }
}
