export class EnquiryNotFoundError extends Error {
  constructor() {
    super('Enquiry not found.');
    this.name = 'EnquiryNotFoundError';
  }
}
