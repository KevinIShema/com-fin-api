import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';

export interface ReceiptRecord {
  id: string;
  orgId: string;
  receiptType: string;
  transactionId: string | null;
  receiptNumber: string;
  issuedToMembershipId: string;
  periodStart: Date | null;
  periodEnd: Date | null;
  storageRef: string | null;
  issuedAt: Date;
}

export interface ListReceiptsFilter {
  page: number;
  pageSize: number;
  issuedToMembershipId?: string;
}

@Injectable()
export class ReceiptRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListReceiptsFilter): Promise<{ items: ReceiptRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = {
      orgId,
      ...(filter.issuedToMembershipId ? { issuedToMembershipId: filter.issuedToMembershipId } : {}),
    };
    const [rows, total] = await Promise.all([
      tx.receipt.findMany({
        where,
        orderBy: { issuedAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.receipt.count({ where }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  async findById(orgId: string, receiptId: string): Promise<ReceiptRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.receipt.findFirst({ where: { id: receiptId, orgId } });
    return row ? this.toRecord(row) : null;
  }

  async findByTransactionId(orgId: string, transactionId: string): Promise<ReceiptRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.receipt.findFirst({ where: { orgId, transactionId } });
    return row ? this.toRecord(row) : null;
  }

  async createTransactionReceipt(
    orgId: string,
    input: { transactionId: string; issuedToMembershipId: string; receiptNumber: string },
  ): Promise<ReceiptRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.receipt.create({
      data: {
        orgId,
        receiptType: 'transaction_receipt',
        transactionId: input.transactionId,
        receiptNumber: input.receiptNumber,
        issuedToMembershipId: input.issuedToMembershipId,
      },
    });
    return this.toRecord(row);
  }

  async nextReceiptNumber(orgId: string): Promise<string> {
    const tx = this.tenantContext.getClient();
    const year = new Date().getUTCFullYear();
    const start = new Date(`${year}-01-01T00:00:00.000Z`);
    const end = new Date(`${year + 1}-01-01T00:00:00.000Z`);
    const count = await tx.receipt.count({
      where: { orgId, issuedAt: { gte: start, lt: end } },
    });
    return `${year}-${String(count + 1).padStart(6, '0')}`;
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    receiptType: string;
    transactionId: string | null;
    receiptNumber: string;
    issuedToMembershipId: string;
    periodStart: Date | null;
    periodEnd: Date | null;
    storageRef: string | null;
    issuedAt: Date;
  }): ReceiptRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      receiptType: row.receiptType,
      transactionId: row.transactionId,
      receiptNumber: row.receiptNumber,
      issuedToMembershipId: row.issuedToMembershipId,
      periodStart: row.periodStart,
      periodEnd: row.periodEnd,
      storageRef: row.storageRef,
      issuedAt: row.issuedAt,
    };
  }
}
