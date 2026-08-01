import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { PostedTransaction, PostTransactionCommand } from '../domain/ledger.types';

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
