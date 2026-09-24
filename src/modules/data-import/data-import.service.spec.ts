import { mock, MockProxy } from 'jest-mock-extended';
import type { PrismaClient } from '@prisma/client';
import { DataImportService } from './data-import.service';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { PasswordService } from '../auth/password.service';

describe('DataImportService', () => {
  let service: DataImportService;
  let tenantContext: MockProxy<TenantContextService>;
  let accountService: MockProxy<AccountService>;
  let ledgerService: MockProxy<LedgerService>;
  let passwordService: MockProxy<PasswordService>;
  let prismaTx: any;

  beforeEach(() => {
    tenantContext = mock<TenantContextService>();
    accountService = mock<AccountService>();
    ledgerService = mock<LedgerService>();
    passwordService = mock<PasswordService>();

    prismaTx = {
      user: {
        findMany: jest.fn().mockResolvedValue([]),
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn(),
      },
      role: {
        findFirst: jest.fn().mockResolvedValue({ id: 'role-member', key: 'member' }),
      },
      group: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue({ id: 'group-1', name: 'Group A' }),
      },
      membership: {
        create: jest.fn(),
      },
    };

    tenantContext.getClient.mockReturnValue(prismaTx as unknown as PrismaClient);
    passwordService.generateTemporaryPassword.mockReturnValue('TempPass123!');
    passwordService.hash.mockResolvedValue('hashed-pass');

    service = new DataImportService(tenantContext, accountService, ledgerService, passwordService);
  });

  describe('parseCsv', () => {
    it('correctly parses standard CSV format with headers', () => {
      const csv = `Full Name,Phone,Email,Opening Shares,Group
Jean Baptiste,+250788123456,jean@example.com,50000,Group A
Mukamana Chantal,,,75000,Group A`;

      const rows = service.parseCsv(csv);
      expect(rows).toHaveLength(2);
      expect(rows[0]).toEqual({
        fullName: 'Jean Baptiste',
        phone: '+250788123456',
        email: 'jean@example.com',
        nationalId: undefined,
        legacyMemberNumber: undefined,
        openingShares: 50000,
        groupName: 'Group A',
      });
      expect(rows[1]).toEqual({
        fullName: 'Mukamana Chantal',
        phone: undefined,
        email: undefined,
        nationalId: undefined,
        legacyMemberNumber: undefined,
        openingShares: 75000,
        groupName: 'Group A',
      });
    });
  });

  describe('preview', () => {
    it('validates rows, detects duplicates, and sums opening shares', async () => {
      prismaTx.user.findMany.mockResolvedValue([{ email: 'taken@example.com', phone: null }]);

      const result = await service.preview('org-1', {
        rows: [
          { fullName: 'Valid Member', phone: '+250788111222', openingShares: 50000 },
          { fullName: 'Offline Member', openingShares: 20000 },
          { fullName: 'Duplicate Email', email: 'taken@example.com', openingShares: 10000 },
          { fullName: '', openingShares: 5000 },
        ],
      });

      expect(result.totalRows).toBe(4);
      expect(result.validRows).toBe(2);
      expect(result.invalidRows).toBe(2);
      expect(result.totalOpeningBalance).toBe(70000);
      expect(result.errors).toHaveLength(2);
      expect(result.errors.some((e) => e.field === 'email')).toBe(true);
      expect(result.errors.some((e) => e.field === 'fullName')).toBe(true);
    });
  });

  describe('execute', () => {
    it('creates members, accounts, and posts balanced opening transaction in ledger', async () => {
      prismaTx.user.create
        .mockResolvedValueOnce({ id: 'user-1', fullName: 'Alice', memberCode: 'CF-AAA111', status: 'active', phone: '+250788000001', email: null })
        .mockResolvedValueOnce({ id: 'user-2', fullName: 'Bob', memberCode: 'CF-BBB222', status: 'unclaimed', phone: null, email: null });

      prismaTx.membership.create
        .mockResolvedValueOnce({ id: 'mem-1', orgId: 'org-1', userId: 'user-1' })
        .mockResolvedValueOnce({ id: 'mem-2', orgId: 'org-1', userId: 'user-2' });

      accountService.ensureMemberSavingsAccount
        .mockResolvedValueOnce({ id: 'acct-1', accountNumber: '1000000001', orgId: 'org-1', accountType: 'member_savings', normalBalanceSide: 'credit' } as any)
        .mockResolvedValueOnce({ id: 'acct-2', accountNumber: '1000000002', orgId: 'org-1', accountType: 'member_savings', normalBalanceSide: 'credit' } as any);

      accountService.ensureOrgLevelAccount.mockResolvedValueOnce({
        id: 'acct-cash',
        accountNumber: '4000000001',
        orgId: 'org-1',
        accountType: 'organisation_cash',
        normalBalanceSide: 'debit',
      } as any);

      ledgerService.postTransaction.mockResolvedValueOnce({
        id: 'tx-opening-1',
        orgId: 'org-1',
        transactionType: 'opening_balance',
        occurredAt: new Date(),
        initiatedBy: 'admin-1',
        description: 'Opening balance',
        idempotencyKey: 'key',
        legs: [],
        replayed: false,
      });

      const result = await service.execute('org-1', 'admin-1', {
        rows: [
          { fullName: 'Alice', phone: '+250788000001', openingShares: 40000 },
          { fullName: 'Bob', openingShares: 60000 },
        ],
      });

      expect(result.importedCount).toBe(2);
      expect(result.totalOpeningBalance).toBe(100000);
      expect(result.transactionId).toBe('tx-opening-1');
      expect(result.members[0].memberCode).toBe('CF-AAA111');
      expect(result.members[0].accountNumber).toBe('1000000001');
      expect(result.members[1].status).toBe('unclaimed');

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          transactionType: 'opening_balance',
          legs: [
            { accountId: 'acct-cash', direction: 'debit', amount: 100000n },
            { accountId: 'acct-1', direction: 'credit', amount: 40000n },
            { accountId: 'acct-2', direction: 'credit', amount: 60000n },
          ],
        }),
      );
    });

    it('rejects attempt to overwrite existing user accounts during execute', async () => {
      prismaTx.user.findFirst = jest.fn().mockResolvedValue({ id: 'existing-user-id', email: 'taken@example.com' });

      await expect(
        service.execute('org-1', 'admin-1', {
          rows: [{ fullName: 'Attacker Impersonator', email: 'taken@example.com', openingShares: 0 }],
        }),
      ).rejects.toThrow('already exists. Cannot overwrite.');
    });
  });

  describe('sanitization & security', () => {
    it('sanitizes CSV formula injection and HTML tags in parseCsv', () => {
      const maliciousCsv = `Full Name,Phone,Email,Opening Shares
=cmd|' /C calc'!A0,+250788123456,<script>alert(1)</script>test@example.com,5000`;

      const rows = service.parseCsv(maliciousCsv);
      expect(rows).toHaveLength(1);
      // Leading formula trigger '=' stripped
      expect(rows[0].fullName).not.toContain('=');
      expect(rows[0].fullName).toBe("cmd|' /C calc'!A0");
      // Script tags stripped
      expect(rows[0].email).not.toContain('<script>');
      expect(rows[0].email).toBe('alert(1)test@example.com');
    });

    it('returns standard template with correct headers', () => {
      const template = service.getTemplateCsv();
      expect(template).toContain('Full Name,Phone,Email,National ID,Opening Shares,Group');
      expect(template).toContain('Mukamana Chantal');
    });
  });
});
