import { Injectable } from '@nestjs/common';
import type { MfaProvider } from './mfa-provider.interface';

/** Phase 1 stub: MFA is never required, every check trivially passes. */
@Injectable()
export class NoopMfaProvider implements MfaProvider {
  async isEnabledFor(_userId: string): Promise<boolean> {
    return false;
  }

  async challenge(_userId: string): Promise<void> {
    // no-op
  }

  async verify(_userId: string, _code: string): Promise<boolean> {
    return true;
  }
}
