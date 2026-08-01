/**
 * MFA hook interface — Phase 1 ships only a no-op stub (NoopMfaProvider). The
 * interface exists now so a real provider (TOTP, SMS OTP, etc.) can be swapped in
 * later without touching AuthService's call sites.
 */
export interface MfaProvider {
  isEnabledFor(userId: string): Promise<boolean>;
  challenge(userId: string): Promise<void>;
  verify(userId: string, code: string): Promise<boolean>;
}

export const MFA_PROVIDER = Symbol('MFA_PROVIDER');
