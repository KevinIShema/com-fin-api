import { randomInt } from 'node:crypto';
import type { AccountType } from '../../modules/ledger/domain/ledger.types';

export const ACCOUNT_TYPE_PREFIXES: Record<AccountType, string> = {
  member_savings: '10',
  member_loan: '20',
  rotation_pool: '30',
  organisation_cash: '40',
  organisation_fee_income: '50',
};

const PREFIX_TO_ACCOUNT_TYPE: Record<string, AccountType> = Object.fromEntries(
  Object.entries(ACCOUNT_TYPE_PREFIXES).map(([type, prefix]) => [prefix, type as AccountType]),
);

/**
 * Calculates the Luhn check digit (Mod 10) for a numeric string payload.
 */
export function calculateLuhnCheckDigit(payload: string): number {
  let sum = 0;
  const reversedDigits = payload.split('').reverse().map(Number);

  for (let i = 0; i < reversedDigits.length; i++) {
    let digit = reversedDigits[i];
    // Double every odd position from the right (0-indexed: index 0, 2, 4...)
    if (i % 2 === 0) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }

  return (10 - (sum % 10)) % 10;
}

/**
 * Generates a 10-digit standardized account number:
 * [2-digit Account Type Prefix] + [7-digit Random Payload] + [1-digit Luhn Check Digit]
 *
 * Example: 1048291038 (Savings account)
 */
export function generateAccountNumber(accountType: AccountType = 'member_savings'): string {
  const prefix = ACCOUNT_TYPE_PREFIXES[accountType] ?? '10';
  const randomSerial = randomInt(1000000, 10000000).toString(); // 7 digits
  const payload = `${prefix}${randomSerial}`;
  const checkDigit = calculateLuhnCheckDigit(payload);
  return `${payload}${checkDigit}`;
}

/**
 * Validates whether an account number is structurally valid and satisfies the Luhn check digit.
 */
export function validateAccountNumber(accountNumber: string): boolean {
  if (!accountNumber || !/^\d{10}$/.test(accountNumber)) {
    return false;
  }
  const payload = accountNumber.slice(0, -1);
  const checkDigit = Number(accountNumber.slice(-1));
  return calculateLuhnCheckDigit(payload) === checkDigit;
}

/**
 * Extracts the AccountType from a valid account number based on its prefix.
 */
export function extractAccountType(accountNumber: string): AccountType | null {
  if (!validateAccountNumber(accountNumber)) return null;
  const prefix = accountNumber.slice(0, 2);
  return PREFIX_TO_ACCOUNT_TYPE[prefix] ?? null;
}
