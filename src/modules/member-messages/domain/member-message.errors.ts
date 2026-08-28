export class MemberMessageNotFoundError extends Error {
  constructor() {
    super('Member message not found.');
    this.name = 'MemberMessageNotFoundError';
  }
}
