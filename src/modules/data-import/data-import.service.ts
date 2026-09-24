import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { generateMemberCode } from '../../common/identity/member-code';
import { PasswordService } from '../auth/password.service';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import type { PostingLeg } from '../ledger/domain/ledger.types';
import type { ExecuteImportDto, ImportMemberRowDto, PreviewImportDto } from './dto/data-import.dto';
import type {
  ImportExecuteResponseDto,
  ImportPreviewResponseDto,
  ImportPreviewRowDto,
  ImportRowErrorDto,
  ImportedMemberSummaryDto,
} from './dto/data-import-response.dto';

export const MAX_IMPORT_ROWS = 1000;
export const MAX_OPENING_BALANCE_PER_MEMBER = 10_000_000_000; // 10 Billion RWF max sanity limit

/**
 * Sanitizes input fields to neutralize:
 * 1. CSV Formula Injection (DDE): leading `=+-@\t\r`
 * 2. Stored Cross-Site Scripting (XSS): HTML/script tags
 * 3. Null bytes & unprintable ASCII control characters
 */
export function sanitizeField(val?: string, maxLength = 100): string | undefined {
  if (!val) return undefined;
  // 1. Strip null bytes & control characters
  let cleaned = val.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/g, '').trim();
  // 2. Strip HTML tags
  cleaned = cleaned.replace(/<[^>]*>?/gm, '');
  // 3. Prevent CSV formula injection: strip leading formula triggers (=, @, +, -, tab, CR)
  // Preserve '+' only for international phone numbers (+250...)
  const isPhone = /^\+[0-9\s-]{7,25}$/.test(cleaned);
  if (!isPhone) {
    cleaned = cleaned.replace(/^[=+\-@\t\r]+/, '');
  }
  // 4. Enforce max length
  if (cleaned.length > maxLength) {
    cleaned = cleaned.substring(0, maxLength);
  }
  return cleaned.trim() || undefined;
}

@Injectable()
export class DataImportService {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly accountService: AccountService,
    private readonly ledgerService: LedgerService,
    private readonly passwordService: PasswordService,
  ) {}

  /**
   * Generates the standard CSV template for administrative downloads.
   */
  getTemplateCsv(): string {
    return [
      'Full Name,Phone,Email,National ID,Opening Shares,Group',
      'Mukamana Chantal,+250788123456,mukamana@example.com,1199080012345678,50000,Group A',
      'Jean Baptiste,,,1198570023456789,75000,Group A',
      'Gasana Eric,+250788654321,,1199280034567890,120000,Group B',
      'Mama Keza,,,,30000,Group A',
    ].join('\n') + '\n';
  }

  /**
   * Parses raw CSV content into sanitized ImportMemberRowDto objects.
   * Tolerates varying headers (e.g. "Full Name", "full_name", "shares", "opening_balance").
   */
  parseCsv(content: string): ImportMemberRowDto[] {
    // Strip BOM if present
    const normalizedContent = content.charCodeAt(0) === 0xfeff ? content.slice(1) : content;

    const lines = normalizedContent
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => line.length > 0);

    if (lines.length < 2) {
      return [];
    }

    if (lines.length - 1 > MAX_IMPORT_ROWS) {
      throw new BadRequestException(`CSV exceeds maximum limit of ${MAX_IMPORT_ROWS} rows.`);
    }

    const parseLine = (line: string): string[] => {
      const result: string[] = [];
      let cur = '';
      let inQuotes = false;
      for (let i = 0; i < line.length; i++) {
        const char = line[i];
        if (char === '"') {
          inQuotes = !inQuotes;
        } else if ((char === ',' || char === ';') && !inQuotes) {
          result.push(cur.trim());
          cur = '';
        } else {
          cur += char;
        }
      }
      result.push(cur.trim());
      return result;
    };

    const rawHeaders = parseLine(lines[0]).map((h) => h.toLowerCase().replace(/[\s_-]+/g, ''));
    const rows: ImportMemberRowDto[] = [];

    const getIndex = (aliases: string[]) => rawHeaders.findIndex((h) => aliases.includes(h));
    const fullNameIdx = getIndex(['fullname', 'name', 'membername', 'umunyamuryango']);
    const phoneIdx = getIndex(['phone', 'telephone', 'tel', 'phonenumber', 'mobile', 'telefoni']);
    const emailIdx = getIndex(['email', 'mail', 'emailaddress', 'imeli']);
    const nationalIdIdx = getIndex(['nationalid', 'nid', 'idnumber', 'indangamuntu']);
    const legacyNumberIdx = getIndex(['legacynumber', 'membernumber', 'passbooknumber', 'oldnumber', 'id']);
    const sharesIdx = getIndex(['openingshares', 'shares', 'openingbalance', 'balance', 'savings', 'imigabane']);
    const groupIdx = getIndex(['group', 'groupname', 'subgroup', 'itsinda']);

    for (let i = 1; i < lines.length; i++) {
      const cols = parseLine(lines[i]);
      if (cols.every((c) => c === '')) continue;

      const rawFullName = fullNameIdx >= 0 ? cols[fullNameIdx] ?? '' : cols[0] ?? '';
      const rawPhone = phoneIdx >= 0 && cols[phoneIdx] ? cols[phoneIdx] : undefined;
      const rawEmail = emailIdx >= 0 && cols[emailIdx] ? cols[emailIdx] : undefined;
      const rawNationalId = nationalIdIdx >= 0 && cols[nationalIdIdx] ? cols[nationalIdIdx] : undefined;
      const rawLegacyNumber = legacyNumberIdx >= 0 && cols[legacyNumberIdx] ? cols[legacyNumberIdx] : undefined;
      const rawShares = sharesIdx >= 0 ? cols[sharesIdx] : undefined;
      const rawGroupName = groupIdx >= 0 && cols[groupIdx] ? cols[groupIdx] : undefined;

      const fullName = sanitizeField(rawFullName, 100) ?? '';
      const phone = sanitizeField(rawPhone, 25);
      const email = sanitizeField(rawEmail, 100);
      const nationalId = sanitizeField(rawNationalId, 30);
      const legacyMemberNumber = sanitizeField(rawLegacyNumber, 50);
      const groupName = sanitizeField(rawGroupName, 100);

      let openingShares = 0;
      if (rawShares) {
        const parsed = parseInt(rawShares.replace(/[^\d.-]/g, ''), 10);
        if (!isNaN(parsed) && parsed > 0) {
          openingShares = Math.min(parsed, MAX_OPENING_BALANCE_PER_MEMBER);
        }
      }

      rows.push({
        fullName,
        phone,
        email,
        nationalId,
        legacyMemberNumber,
        openingShares,
        groupName,
      });
    }

    return rows;
  }

  async preview(orgId: string, input: PreviewImportDto): Promise<ImportPreviewResponseDto> {
    const tx = this.tenantContext.getClient();
    let rows = input.rows ?? [];
    if (rows.length === 0 && input.csvContent) {
      rows = this.parseCsv(input.csvContent);
    }

    if (rows.length === 0) {
      throw new BadRequestException('No rows provided to import.');
    }

    if (rows.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(`Batch exceeds maximum allowed limit of ${MAX_IMPORT_ROWS} rows.`);
    }

    const errors: ImportRowErrorDto[] = [];
    const previewRows: ImportPreviewRowDto[] = [];

    const seenPhones = new Set<string>();
    const seenEmails = new Set<string>();

    const phonesToCheck = rows
      .map((r) => sanitizeField(r.phone, 25))
      .filter((p): p is string => Boolean(p));

    const emailsToCheck = rows
      .map((r) => sanitizeField(r.email, 100)?.toLowerCase())
      .filter((e): e is string => Boolean(e));

    // IDOR / Security check: verify against all existing platform users to prevent account hijacking
    const existingUsers = await tx.user.findMany({
      where: {
        OR: [
          ...(phonesToCheck.length > 0 ? [{ phone: { in: phonesToCheck } }] : []),
          ...(emailsToCheck.length > 0 ? [{ email: { in: emailsToCheck, mode: 'insensitive' as const } }] : []),
        ],
      },
      select: { email: true, phone: true },
    });

    const existingPhones = new Set(existingUsers.map((u) => u.phone).filter(Boolean));
    const existingEmails = new Set(existingUsers.map((u) => u.email?.toLowerCase()).filter(Boolean));

    let validCount = 0;
    let totalOpeningBalance = 0;

    for (let i = 0; i < rows.length; i++) {
      const rawRow = rows[i];
      const rowNum = i + 1;
      const rowErrors: string[] = [];
      const rowWarnings: string[] = [];

      // Sanitization
      const fullName = sanitizeField(rawRow.fullName, 100) ?? '';
      const email = sanitizeField(rawRow.email, 100)?.toLowerCase();
      const phone = sanitizeField(rawRow.phone, 25);
      const groupName = sanitizeField(rawRow.groupName, 100);

      // 1. Full name validation
      if (!fullName || fullName.length < 2) {
        rowErrors.push('Full name is required (minimum 2 characters).');
        errors.push({ rowNumber: rowNum, fullName, field: 'fullName', message: 'Full name is required (minimum 2 characters).' });
      }

      // 2. Email format & collision check
      if (email) {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
          rowErrors.push('Invalid email address format.');
          errors.push({ rowNumber: rowNum, fullName, field: 'email', message: 'Invalid email address format.' });
        } else if (seenEmails.has(email)) {
          rowErrors.push('Duplicate email address within this import batch.');
          errors.push({ rowNumber: rowNum, fullName, field: 'email', message: 'Duplicate email address within this import batch.' });
        } else if (existingEmails.has(email)) {
          rowErrors.push('Email is already registered. To add existing members, please use Member Invitations.');
          errors.push({ rowNumber: rowNum, fullName, field: 'email', message: 'Email is already registered.' });
        } else {
          seenEmails.add(email);
        }
      }

      // 3. Phone format & collision check
      if (phone) {
        if (!/^\+?[0-9\s-]{7,25}$/.test(phone)) {
          rowErrors.push('Invalid phone number format.');
          errors.push({ rowNumber: rowNum, fullName, field: 'phone', message: 'Invalid phone number format.' });
        } else if (seenPhones.has(phone)) {
          rowErrors.push('Duplicate phone number within this import batch.');
          errors.push({ rowNumber: rowNum, fullName, field: 'phone', message: 'Duplicate phone number within this import batch.' });
        } else if (existingPhones.has(phone)) {
          rowErrors.push('Phone number is already registered. To add existing members, please use Member Invitations.');
          errors.push({ rowNumber: rowNum, fullName, field: 'phone', message: 'Phone number is already registered.' });
        } else {
          seenPhones.add(phone);
        }
      }

      // 4. Offline member indication
      if (!email && !phone) {
        rowWarnings.push('Offline member: An unclaimed account will be created with a Member Code for identification.');
      }

      // 5. Opening shares check
      const shares = rawRow.openingShares !== undefined ? Math.max(0, Number(rawRow.openingShares)) : 0;
      if (isNaN(shares) || shares < 0 || shares > MAX_OPENING_BALANCE_PER_MEMBER) {
        rowErrors.push(`Opening shares balance must be between 0 and ${MAX_OPENING_BALANCE_PER_MEMBER.toLocaleString()} RWF.`);
        errors.push({ rowNumber: rowNum, fullName, field: 'openingShares', message: 'Invalid amount.' });
      }

      const isValid = rowErrors.length === 0;
      if (isValid) {
        validCount++;
        totalOpeningBalance += shares;
      }

      previewRows.push({
        rowNumber: rowNum,
        fullName: fullName || '—',
        phone: phone ?? null,
        email: email ?? null,
        groupName: groupName ?? null,
        openingShares: shares,
        status: rowErrors.length > 0 ? 'error' : rowWarnings.length > 0 ? 'warning' : 'valid',
        warnings: rowWarnings,
        errors: rowErrors,
      });
    }

    return {
      totalRows: rows.length,
      validRows: validCount,
      invalidRows: rows.length - validCount,
      totalOpeningBalance,
      errors,
      previewRows,
    };
  }

  async execute(orgId: string, adminUserId: string, input: ExecuteImportDto): Promise<ImportExecuteResponseDto> {
    const tx = this.tenantContext.getClient();
    const rows = input.rows;

    if (!rows || rows.length === 0) {
      throw new BadRequestException('No rows provided for import.');
    }

    if (rows.length > MAX_IMPORT_ROWS) {
      throw new BadRequestException(`Batch exceeds maximum allowed limit of ${MAX_IMPORT_ROWS} rows.`);
    }

    // Resolve 'member' role strictly in organisation scope
    const memberRole = await tx.role.findFirst({
      where: { key: 'member', scope: 'organisation' },
    });
    if (!memberRole) {
      throw new Error("Default 'member' role not found.");
    }

    const groupCache = new Map<string, string>();
    const creditLegs: PostingLeg[] = [];
    const importedMembers: ImportedMemberSummaryDto[] = [];
    let totalOpeningBalanceBigInt = 0n;

    for (const rawRow of rows) {
      const fullName = sanitizeField(rawRow.fullName, 100);
      if (!fullName || fullName.length < 2) {
        continue;
      }

      const email = sanitizeField(rawRow.email, 100)?.toLowerCase();
      const phone = sanitizeField(rawRow.phone, 25);
      const groupName = sanitizeField(rawRow.groupName, 100);

      // Security check: Refuse to hijack or overwrite existing user credentials
      if (email || phone) {
        const existing = await tx.user.findFirst({
          where: {
            OR: [
              ...(email ? [{ email }] : []),
              ...(phone ? [{ phone }] : []),
            ],
          },
        });
        if (existing) {
          throw new BadRequestException(`Account with ${email ?? phone} already exists. Cannot overwrite.`);
        }
      }

      // 1. Resolve or create Group scoped strictly to orgId (anti-IDOR)
      let groupId: string | null = null;
      if (groupName) {
        const key = groupName.toLowerCase();
        if (groupCache.has(key)) {
          groupId = groupCache.get(key)!;
        } else {
          const existingGroup = await tx.group.findFirst({
            where: { orgId, name: { equals: groupName, mode: 'insensitive' } },
          });
          if (existingGroup) {
            groupId = existingGroup.id;
          } else {
            const newGroup = await tx.group.create({
              data: { orgId, name: groupName },
            });
            groupId = newGroup.id;
          }
          groupCache.set(key, groupId);
        }
      }

      // 2. Generate credentials & identity
      const temporaryPassword = this.passwordService.generateTemporaryPassword();
      const passwordHash = await this.passwordService.hash(temporaryPassword);
      const memberCode = generateMemberCode();
      const isClaimed = Boolean(email || phone);

      // 3. Create User
      const user = await tx.user.create({
        data: {
          memberCode,
          fullName,
          email: email ?? null,
          phone: phone ?? null,
          passwordHash,
          preferredLanguage: 'rw',
          status: isClaimed ? 'active' : 'unclaimed',
        },
      });

      // 4. Create Membership strictly within orgId (anti-IDOR)
      const membership = await tx.membership.create({
        data: {
          orgId,
          userId: user.id,
          roleId: memberRole.id,
          groupId,
          status: 'active',
        },
      });

      // 5. Ensure member savings Account strictly within orgId
      const savingsAccount = await this.accountService.ensureMemberSavingsAccount(orgId, membership.id);

      const openingShares = rawRow.openingShares ? Math.max(0, Math.floor(Number(rawRow.openingShares))) : 0;

      if (openingShares > 0) {
        const amountBigInt = BigInt(Math.min(openingShares, MAX_OPENING_BALANCE_PER_MEMBER));
        totalOpeningBalanceBigInt += amountBigInt;
        creditLegs.push({
          accountId: savingsAccount.id,
          direction: 'credit',
          amount: amountBigInt,
        });
      }

      importedMembers.push({
        memberId: membership.id,
        userId: user.id,
        fullName: user.fullName,
        memberCode: user.memberCode,
        accountNumber: savingsAccount.accountNumber,
        openingShares,
        status: user.status,
        phone: user.phone,
        email: user.email,
      });
    }

    // 6. Post double-entry transaction for opening balances if any > 0
    let transactionId: string | null = null;
    if (creditLegs.length > 0) {
      const cashAccount = await this.accountService.ensureOrgLevelAccount(orgId, 'organisation_cash');
      const debitLeg: PostingLeg = {
        accountId: cashAccount.id,
        direction: 'debit',
        amount: totalOpeningBalanceBigInt,
      };

      const idempotencyKey = input.idempotencyKey ?? `import-opening-${orgId}-${randomUUID()}`;
      const posted = await this.ledgerService.postTransaction({
        orgId,
        transactionType: 'opening_balance',
        description: `Historical opening balance migration (${creditLegs.length} members)`,
        idempotencyKey,
        initiatedBy: adminUserId,
        legs: [debitLeg, ...creditLegs],
      });
      transactionId = posted.id;
    }

    return {
      importedCount: importedMembers.length,
      totalOpeningBalance: Number(totalOpeningBalanceBigInt),
      transactionId,
      members: importedMembers,
    };
  }
}
