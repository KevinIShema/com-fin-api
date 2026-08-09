import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type {
  LedgerEntryRecord,
  PostedTransaction,
  PostTransactionCommand,
  TransactionReversalRecord,
  TransactionType,
} from '../domain/ledger.types';

export interface ListAccountEntriesFilter {
  page: number;
  pageSize: number;
}

export interface ListTransactionsFilter {
  transactionType?: TransactionType;
  occurredAfter?: Date;
  occurredBefore?: Date;
  page: number;
  pageSize: number;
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

  /** Every leg ever posted against this one account — the "my transaction history" view (statements' own use case, generalized). */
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
        include: { transaction: { select: { transactionType: true, description: true, occurredAt: true } } },
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.ledgerEntry.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        accountId: row.accountId,
        direction: row.direction as LedgerEntryRecord['direction'],
        amount: row.amount,
        createdAt: row.createdAt,
        transactionId: row.transactionId,
        transactionType: row.transaction.transactionType as TransactionType,
        transactionDescription: row.transaction.description,
        occurredAt: row.transaction.occurredAt,
      })),
      total,
    };
  }

  /** Org-wide, not account-scoped — staff browsing the whole ledger, not one member's account (see listEntriesForAccount for that). */
  async listTransactions(orgId: string, filter: ListTransactionsFilter): Promise<{ items: PostedTransaction[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = {
      orgId,
      ...(filter.transactionType ? { transactionType: filter.transactionType } : {}),
      ...(filter.occurredAfter || filter.occurredBefore
        ? { occurredAt: { ...(filter.occurredAfter ? { gte: filter.occurredAfter } : {}), ...(filter.occurredBefore ? { lte: filter.occurredBefore } : {}) } }
        : {}),
    };
    const [rows, total] = await Promise.all([
      tx.transaction.findMany({
        where,
        include: { ledgerEntries: true },
        orderBy: { occurredAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.transaction.count({ where }),
    ]);
    return { items: rows.map((row) => this.toPostedTransaction(row, false)), total };
  }

  async findById(orgId: string, id: string): Promise<PostedTransaction | null> {
    const tx = this.tenantContext.getClient();
    const found = await tx.transaction.findFirst({ where: { id, orgId }, include: { ledgerEntries: true } });
    return found ? this.toPostedTransaction(found, false) : null;
  }

  async findReversalForOriginal(orgId: string, originalTransactionId: string): Promise<TransactionReversalRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.transactionReversal.findFirst({ where: { orgId, originalTransactionId } });
    return row;
  }

  async recordReversal(
    orgId: string,
    originalTransactionId: string,
    reversalTransactionId: string,
    reason: string,
    initiatedByUserId: string,
  ): Promise<TransactionReversalRecord> {
    const tx = this.tenantContext.getClient();
    return tx.transactionReversal.create({
      data: { orgId, originalTransactionId, reversalTransactionId, reason, initiatedByUserId },
    });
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
