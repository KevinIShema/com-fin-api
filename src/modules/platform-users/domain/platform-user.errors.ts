export class PlatformUserNotFoundError extends Error {
  constructor() {
    super('User not found.');
    this.name = 'PlatformUserNotFoundError';
  }
}
