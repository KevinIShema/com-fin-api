import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { LedgerEntryRecord, PostedTransaction, PostTransactionCommand, TransactionRecord } from '../domain/ledger.types';

export interface ListAccountEntriesFilter {
  page: number;
  pageSize: number;
}

export interface ListTransactionsFilter {
  page: number;
  pageSize: number;
}

export interface TransactionReversalRecord {
  id: string;
  orgId: string;
  originalTransactionId: string;
  reversalTransactionId: string;
  reason: string;
  initiatedByUserId: string;
  createdAt: Date;
}

/**
 * The ONLY code path in the entire application permitted to write `transaction` or
 * `ledger_entry` rows. Every other module reaches the ledger exclusively through
 * LedgerService.postTransaction(), never through this repository or its own Prisma
 * queries against these tables.
 */
@Injectable()
export class LedgerRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async findByIdempotencyKey(orgId: string, idempotencyKey: string): Promise<PostedTransaction | null> {
    const tx = this.tenantContext.getClient();
    const found = await tx.transaction.findUnique({
      where: { orgId_idempotencyKey: { orgId, idempotencyKey } },
      include: { ledgerEntries: true },
    });
    if (!found) return null;
    return this.toPostedTransaction(found, true);
  }

  async createTransactionWithEntries(cmd: PostTransactionCommand): Promise<PostedTransaction> {
    const tx = this.tenantContext.getClient();
    const created = await tx.transaction.create({
      data: {
        orgId: cmd.orgId,
        transactionType: cmd.transactionType,
        description: cmd.description,
        idempotencyKey: cmd.idempotencyKey,
        initiatedBy: cmd.initiatedBy,
        occurredAt: cmd.occurredAt ?? new Date(),
        ledgerEntries: {
          create: cmd.legs.map((leg) => ({
            orgId: cmd.orgId,
            accountId: leg.accountId,
            direction: leg.direction,
            amount: leg.amount,
          })),
        },
      },
      include: { ledgerEntries: true },
    });
    return this.toPostedTransaction(created, false);
  }

  /** Balance is always derived, never stored — sign convention applied by the caller per account.normalBalanceSide. */
  async sumEntriesByDirection(accountId: string): Promise<{ debit: bigint; credit: bigint }> {
    const tx = this.tenantContext.getClient();
    const [debit, credit] = await Promise.all([
      tx.ledgerEntry.aggregate({ where: { accountId, direction: 'debit' }, _sum: { amount: true } }),
      tx.ledgerEntry.aggregate({ where: { accountId, direction: 'credit' }, _sum: { amount: true } }),
    ]);
    return { debit: debit._sum.amount ?? 0n, credit: credit._sum.amount ?? 0n };
  }

  async listTransactions(
    orgId: string,
    filter: ListTransactionsFilter,
  ): Promise<{ items: PostedTransaction[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const [rows, total] = await Promise.all([
      tx.transaction.findMany({
        where: { orgId },
        orderBy: { occurredAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        include: { ledgerEntries: true },
      }),
      tx.transaction.count({ where: { orgId } }),
    ]);
    return { items: rows.map((row) => this.toPostedTransaction(row, false)), total };
  }

  async findById(orgId: string, transactionId: string): Promise<PostedTransaction | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.transaction.findFirst({
      where: { id: transactionId, orgId },
      include: { ledgerEntries: true },
    });
    return row ? this.toPostedTransaction(row, false) : null;
  }

  async listEntriesForAccount(
    orgId: string,
    accountId: string,
    filter: ListAccountEntriesFilter,
  ): Promise<{ items: LedgerEntryRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = { orgId, accountId };
    const [rows, total] = await Promise.all([
      tx.ledgerEntry.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        include: { transaction: true },
      }),
      tx.ledgerEntry.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        orgId: row.orgId,
        transactionId: row.transactionId,
        accountId: row.accountId,
        direction: row.direction as 'debit' | 'credit',
        amount: row.amount,
        createdAt: row.createdAt,
        occurredAt: row.transaction.occurredAt,
        transactionType: row.transaction.transactionType,
        transactionDescription: row.transaction.description,
      })),
      total,
    };
  }

  async findReversalForOriginal(orgId: string, originalTransactionId: string): Promise<TransactionReversalRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.transactionReversal.findFirst({ where: { orgId, originalTransactionId } });
    return row
      ? {
          id: row.id,
          orgId: row.orgId,
          originalTransactionId: row.originalTransactionId,
          reversalTransactionId: row.reversalTransactionId,
          reason: row.reason,
          initiatedByUserId: row.initiatedByUserId,
          createdAt: row.createdAt,
        }
      : null;
  }

  async recordReversal(
    orgId: string,
    originalTransactionId: string,
    reversalTransactionId: string,
    reason: string,
    initiatedByUserId: string,
  ): Promise<void> {
    const tx = this.tenantContext.getClient();
    await tx.transactionReversal.create({
      data: { orgId, originalTransactionId, reversalTransactionId, reason, initiatedByUserId },
    });
  }

  async findTransactionById(orgId: string, transactionId: string): Promise<TransactionRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.transaction.findFirst({ where: { id: transactionId, orgId } });
    return row ? this.toTransactionRecord(row) : null;
  }

  async listMemberContributionTransactions(
    orgId: string,
    accountId: string,
    limit: number,
  ): Promise<
    {
      id: string;
      orgId: string;
      transactionType: string;
      description: string | null;
      amount: number;
      status: string;
      occurredAt: Date;
    }[]
  > {
    const tx = this.tenantContext.getClient();
    const rows = await tx.ledgerEntry.findMany({
      where: { orgId, accountId },
      orderBy: { createdAt: 'desc' },
      include: { transaction: true },
      take: limit * 4,
    });
    const seen = new Set<string>();
    const items: {
      id: string;
      orgId: string;
      transactionType: string;
      description: string | null;
      amount: number;
      status: string;
      occurredAt: Date;
    }[] = [];

    for (const row of rows) {
      if (seen.has(row.transactionId)) continue;
      seen.add(row.transactionId);
      const legs = await tx.ledgerEntry.findMany({ where: { accountId, transactionId: row.transactionId } });
      let signed = 0n;
      for (const leg of legs) {
        signed += leg.direction === 'credit' ? leg.amount : -leg.amount;
      }
      items.push({
        id: row.transaction.id,
        orgId: row.transaction.orgId,
        transactionType: row.transaction.transactionType,
        description: row.transaction.description,
        amount: Number(signed),
        status: 'completed',
        occurredAt: row.transaction.occurredAt,
      });
      if (items.length >= limit) break;
    }
    return items;
  }

  async listLedgerEntriesForTransaction(orgId: string, transactionId: string): Promise<LedgerEntryRecord[]> {
    const tx = this.tenantContext.getClient();
    const txn = await tx.transaction.findFirst({ where: { id: transactionId, orgId } });
    if (!txn) return [];
    const rows = await tx.ledgerEntry.findMany({
      where: { orgId, transactionId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map((row) => ({
      id: row.id,
      orgId: row.orgId,
      transactionId: row.transactionId,
      accountId: row.accountId,
      direction: row.direction as 'debit' | 'credit',
      amount: row.amount,
      createdAt: row.createdAt,
      occurredAt: txn.occurredAt,
      transactionType: txn.transactionType,
      transactionDescription: txn.description,
    }));
  }

  private toTransactionRecord(row: {
    id: string;
    orgId: string;
    transactionType: string;
    description: string | null;
    idempotencyKey: string;
    initiatedBy: string;
    occurredAt: Date;
    createdAt: Date;
  }): TransactionRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      transactionType: row.transactionType,
      description: row.description,
      idempotencyKey: row.idempotencyKey,
      initiatedBy: row.initiatedBy,
      occurredAt: row.occurredAt,
      createdAt: row.createdAt,
    };
  }

  private toPostedTransaction(
    row: {
      id: string;
      orgId: string;
      transactionType: string;
      description: string | null;
      idempotencyKey: string;
      initiatedBy: string;
      occurredAt: Date;
      ledgerEntries: { accountId: string; direction: string; amount: bigint }[];
    },
    replayed: boolean,
  ): PostedTransaction {
    return {
      id: row.id,
      orgId: row.orgId,
      transactionType: row.transactionType as PostedTransaction['transactionType'],
      description: row.description,
      idempotencyKey: row.idempotencyKey,
      initiatedBy: row.initiatedBy,
      occurredAt: row.occurredAt,
      legs: row.ledgerEntries.map((e) => ({
        accountId: e.accountId,
        direction: e.direction as 'debit' | 'credit',
        amount: e.amount,
      })),
      replayed,
    };
  }
}
