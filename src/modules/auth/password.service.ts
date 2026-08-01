import { Injectable } from '@nestjs/common';
import { randomInt } from 'node:crypto';
import * as argon2 from 'argon2';

// Excludes visually-ambiguous characters (0/O, 1/l/I) since these are meant to
// be read aloud or copied by hand to a member without a device to paste into.
const TEMP_PASSWORD_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
const TEMP_PASSWORD_LENGTH = 12;

@Injectable()
export class PasswordService {
  hash(plain: string): Promise<string> {
    return argon2.hash(plain);
  }

  verify(hash: string, plain: string): Promise<boolean> {
    return argon2.verify(hash, plain);
  }

  /**
   * A one-time plaintext temporary password for a newly registered member/admin
   * who has no password of their own yet. Returned once in the API response by
   * the caller (never logged, never stored in plaintext) so an admin/platform
   * staffer can relay it directly — the realistic onboarding path for members
   * without reliable email/smartphone access.
   */
  generateTemporaryPassword(): string {
    let result = '';
    for (let i = 0; i < TEMP_PASSWORD_LENGTH; i++) {
      result += TEMP_PASSWORD_ALPHABET[randomInt(TEMP_PASSWORD_ALPHABET.length)];
    }
    return result;
  }
}
