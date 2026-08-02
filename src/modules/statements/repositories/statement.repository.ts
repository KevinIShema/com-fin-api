import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';

export interface StatementEntryRow {
  createdAt: Date;
  direction: 'debit' | 'credit';
  amount: bigint;
  transactionId: string;
  transactionType: string;
  description: string | null;
}

@Injectable()
export class StatementRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  /** Direction-aware sum of every entry strictly before `before` — the account's opening balance for a windowed statement. */
  async sumEntriesBeforeByDirection(accountId: string, before: Date): Promise<{ debit: bigint; credit: bigint }> {
    const tx = this.tenantContext.getClient();
    const [debit, credit] = await Promise.all([
      tx.ledgerEntry.aggregate({ where: { accountId, direction: 'debit', createdAt: { lt: before } }, _sum: { amount: true } }),
      tx.ledgerEntry.aggregate({ where: { accountId, direction: 'credit', createdAt: { lt: before } }, _sum: { amount: true } }),
    ]);
    return { debit: debit._sum.amount ?? 0n, credit: credit._sum.amount ?? 0n };
  }

  async listEntriesInWindow(accountId: string, periodStart: Date, periodEnd: Date): Promise<StatementEntryRow[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.ledgerEntry.findMany({
      where: { accountId, createdAt: { gte: periodStart, lte: periodEnd } },
      orderBy: { createdAt: 'asc' },
      include: { transaction: { select: { id: true, transactionType: true, description: true } } },
    });
    return rows.map((row) => ({
      createdAt: row.createdAt,
      direction: row.direction as 'debit' | 'credit',
      amount: row.amount,
      transactionId: row.transaction.id,
      transactionType: row.transaction.transactionType,
      description: row.transaction.description,
    }));
  }
}
