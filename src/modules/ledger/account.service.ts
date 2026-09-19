import { Injectable } from '@nestjs/common';
import { AccountRepository } from './repositories/account.repository';
import { LedgerService } from './ledger.service';
import type { AccountRecord, AccountType } from './domain/ledger.types';

const ORG_LEVEL_ACCOUNT_TYPES: AccountType[] = ['rotation_pool', 'organisation_cash', 'organisation_fee_income'];

/**
 * Normal balance side is fixed per account type — never left to callers.
 * member_loan is debit-normal: it's an asset from the org's perspective (money
 * owed TO the org by the member), the same treatment as organisation_cash.
 */
function normalBalanceSideFor(accountType: AccountType): 'debit' | 'credit' {
  return accountType === 'member_savings' || accountType === 'rotation_pool' ? 'credit' : 'debit';
}

@Injectable()
export class AccountService {
  constructor(
    private readonly accountRepository: AccountRepository,
    private readonly ledgerService: LedgerService,
  ) {}

  /** Idempotent: returns the existing org-level account (e.g. organisation_cash) if already provisioned. */
  async ensureOrgLevelAccount(orgId: string, accountType: Exclude<AccountType, 'member_savings' | 'member_loan'>): Promise<AccountRecord> {
    if (!ORG_LEVEL_ACCOUNT_TYPES.includes(accountType)) {
      throw new Error(`${accountType} is not a valid org-level account type.`);
    }
    const existing = await this.accountRepository.findOrgLevelAccount(orgId, accountType);
    if (existing) return existing;
    return this.accountRepository.create({ orgId, accountType, normalBalanceSide: normalBalanceSideFor(accountType) });
  }

  /** Idempotent: returns the member's existing savings account if already provisioned. */
  async ensureMemberSavingsAccount(orgId: string, membershipId: string): Promise<AccountRecord> {
    const existing = await this.accountRepository.findByOwnerMembership(orgId, membershipId, 'member_savings');
    if (existing) return existing;
    return this.accountRepository.create({
      orgId,
      ownerMembershipId: membershipId,
      accountType: 'member_savings',
      normalBalanceSide: normalBalanceSideFor('member_savings'),
    });
  }

  /** Idempotent: returns the member's existing loan account if already provisioned. */
  async ensureMemberLoanAccount(orgId: string, membershipId: string): Promise<AccountRecord> {
    const existing = await this.accountRepository.findByOwnerMembership(orgId, membershipId, 'member_loan');
    if (existing) return existing;
    return this.accountRepository.create({
      orgId,
      ownerMembershipId: membershipId,
      accountType: 'member_loan',
      normalBalanceSide: normalBalanceSideFor('member_loan'),
    });
  }

  async getBalance(orgId: string, accountId: string): Promise<bigint> {
    return this.ledgerService.getAccountBalance(orgId, accountId);
  }

  async findById(orgId: string, accountId: string): Promise<AccountRecord | null> {
    return this.accountRepository.findById(orgId, accountId);
  }

  async findByAccountNumber(accountNumber: string): Promise<AccountRecord | null> {
    return this.accountRepository.findByAccountNumber(accountNumber);
  }

  async findByAccountNumberInOrg(orgId: string, accountNumber: string): Promise<AccountRecord | null> {
    return this.accountRepository.findByAccountNumberInOrg(orgId, accountNumber);
  }

  async findOwnedAccount(orgId: string, membershipId: string, accountType: AccountType): Promise<AccountRecord | null> {
    return this.accountRepository.findByOwnerMembership(orgId, membershipId, accountType);
  }

  async list(orgId: string, filter: { page: number; pageSize: number }) {
    const { items, total } = await this.accountRepository.list(orgId, filter);
    return {
      items: items.map((account) => ({
        id: account.id,
        accountNumber: account.accountNumber,
        orgId: account.orgId,
        ownerMembershipId: account.ownerMembershipId,
        accountType: account.accountType,
        normalBalanceSide: account.normalBalanceSide,
        currency: account.currency,
        status: account.status,
        createdAt: account.createdAt ?? new Date(0),
        updatedAt: account.updatedAt ?? new Date(0),
      })),
      total,
    };
  }
}
