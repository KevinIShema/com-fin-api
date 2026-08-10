export interface PasswordResetDeliveryPayload {
  identifier: string;
  email: string | null;
  phone: string | null;
  code: string;
  expiresInMinutes: number;
  preferredLanguage: 'en' | 'rw';
}

export interface PasswordResetDeliveryProvider {
  sendResetCode(payload: PasswordResetDeliveryPayload): Promise<void>;
}

export const PASSWORD_RESET_DELIVERY = Symbol('PASSWORD_RESET_DELIVERY');
