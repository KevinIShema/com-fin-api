import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import { generateAccountNumber } from '../../../common/identity/account-number';
import type { AccountRecord, AccountType } from '../domain/ledger.types';

@Injectable()
export class AccountRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: { page: number; pageSize: number }): Promise<{ items: AccountRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const [rows, total] = await Promise.all([
      tx.account.findMany({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.account.count({ where: { orgId } }),
    ]);
    return { items: rows.map((row) => this.toAccountRecord(row)), total };
  }

  async findById(orgId: string, accountId: string): Promise<AccountRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.account.findFirst({ where: { id: accountId, orgId } });
    return row ? this.toAccountRecord(row) : null;
  }

  async findByAccountNumber(accountNumber: string): Promise<AccountRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.account.findUnique({ where: { accountNumber } });
    return row ? this.toAccountRecord(row) : null;
  }

  async findByAccountNumberInOrg(orgId: string, accountNumber: string): Promise<AccountRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.account.findFirst({ where: { orgId, accountNumber } });
    return row ? this.toAccountRecord(row) : null;
  }

  async findByOwnerMembership(orgId: string, membershipId: string, accountType: AccountType): Promise<AccountRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.account.findFirst({
      where: { orgId, ownerMembershipId: membershipId, accountType },
    });
    return row ? this.toAccountRecord(row) : null;
  }

  async findOrgLevelAccount(orgId: string, accountType: AccountType): Promise<AccountRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.account.findFirst({
      where: { orgId, accountType, ownerMembershipId: null },
    });
    return row ? this.toAccountRecord(row) : null;
  }

  async create(input: {
    orgId: string;
    ownerMembershipId?: string | null;
    accountType: AccountType;
    normalBalanceSide: 'debit' | 'credit';
    currency?: string;
    accountNumber?: string;
  }): Promise<AccountRecord> {
    const tx = this.tenantContext.getClient();
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const accountNumber = input.accountNumber ?? generateAccountNumber(input.accountType);
        const row = await tx.account.create({
          data: {
            orgId: input.orgId,
            accountNumber,
            ownerMembershipId: input.ownerMembershipId ?? null,
            accountType: input.accountType,
            normalBalanceSide: input.normalBalanceSide,
            currency: input.currency ?? 'RWF',
          },
        });
        return this.toAccountRecord(row);
      } catch (err) {
        const isAccountNumberCollision =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          (err.meta?.target as string[] | undefined)?.includes('account_number');
        if (!isAccountNumberCollision) throw err;
      }
    }
    throw new Error('Failed to generate a unique account number after 5 attempts.');
  }

  private toAccountRecord(row: {
    id: string;
    accountNumber: string;
    orgId: string;
    ownerMembershipId: string | null;
    accountType: string;
    normalBalanceSide: string;
    currency: string;
    status: string;
    createdAt?: Date;
    updatedAt?: Date;
  }): AccountRecord {
    return {
      id: row.id,
      accountNumber: row.accountNumber,
      orgId: row.orgId,
      ownerMembershipId: row.ownerMembershipId,
      accountType: row.accountType as AccountType,
      normalBalanceSide: row.normalBalanceSide as 'debit' | 'credit',
      currency: row.currency,
      status: row.status as 'active' | 'closed',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
