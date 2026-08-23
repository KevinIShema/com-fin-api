export class MemberMessageNotFoundError extends Error {
  constructor() {
    super('Member message not found.');
    this.name = 'MemberMessageNotFoundError';
  }
}

export class MemberMessageNotPendingError extends Error {
  constructor(status: string) {
    super(`Member message has already been decided (status: ${status}) and cannot be resolved again.`);
    this.name = 'MemberMessageNotPendingError';
  }
}
