export class MeetingNotFoundError extends Error {
  constructor() {
    super('Meeting not found.');
    this.name = 'MeetingNotFoundError';
  }
}

export class MeetingFinalizedError extends Error {
  constructor() {
    super('Meeting is finalized — attendance and details cannot be changed.');
    this.name = 'MeetingFinalizedError';
  }
}
