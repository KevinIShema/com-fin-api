import { randomBytes } from 'node:crypto';

// Excludes 0/O/1/I so a code stays unambiguous when read aloud or typed by hand.
const MEMBER_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates a candidate short, human-typeable user code, e.g. "CF-7K3P9M". Not guaranteed unique — callers must retry on a unique-constraint collision against `user.member_code`. */
export function generateMemberCode(): string {
  const bytes = randomBytes(6);
  let suffix = '';
  for (const byte of bytes) suffix += MEMBER_CODE_ALPHABET[byte % MEMBER_CODE_ALPHABET.length];
  return `CF-${suffix}`;
}
