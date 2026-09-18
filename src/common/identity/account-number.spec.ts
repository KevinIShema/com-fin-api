import {
  generateAccountNumber,
  validateAccountNumber,
  calculateLuhnCheckDigit,
  extractAccountType,
  ACCOUNT_TYPE_PREFIXES,
} from './account-number';
import type { AccountType } from '../../modules/ledger/domain/ledger.types';

describe('account-number', () => {
  describe('calculateLuhnCheckDigit & validateAccountNumber', () => {
    it('generates a 10-digit valid account number for each account type', () => {
      const types: AccountType[] = [
        'member_savings',
        'member_loan',
        'rotation_pool',
        'organisation_cash',
        'organisation_fee_income',
      ];

      for (const type of types) {
        const accountNumber = generateAccountNumber(type);
        expect(accountNumber).toHaveLength(10);
        expect(/^\d{10}$/.test(accountNumber)).toBe(true);
        expect(accountNumber.startsWith(ACCOUNT_TYPE_PREFIXES[type])).toBe(true);
        expect(validateAccountNumber(accountNumber)).toBe(true);
        expect(extractAccountType(accountNumber)).toBe(type);
      }
    });

    it('rejects invalid or tampered account numbers', () => {
      const valid = generateAccountNumber('member_savings');
      expect(validateAccountNumber(valid)).toBe(true);

      // Single-digit typo at the end
      const lastDigit = Number(valid.slice(-1));
      const tamperedCheck = valid.slice(0, -1) + ((lastDigit + 1) % 10).toString();
      expect(validateAccountNumber(tamperedCheck)).toBe(false);

      // Invalid length
      expect(validateAccountNumber('12345')).toBe(false);
      expect(validateAccountNumber('12345678901')).toBe(false);

      // Non-numeric
      expect(validateAccountNumber('10ABCD5678')).toBe(false);
      expect(validateAccountNumber('')).toBe(false);
    });

    it('detects adjacent digit transposition errors', () => {
      // Pick an account number where two adjacent digits differ
      let valid = '';
      for (let i = 0; i < 50; i++) {
        const candidate = generateAccountNumber('member_savings');
        if (candidate[3] !== candidate[4]) {
          valid = candidate;
          break;
        }
      }

      const transposed =
        valid.slice(0, 3) + valid[4] + valid[3] + valid.slice(5);
      expect(validateAccountNumber(transposed)).toBe(false);
    });
  });
});
