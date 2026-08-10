import { Injectable } from '@nestjs/common';
import { ReceiptNotFoundError, TransactionNotFoundError } from './domain/receipt.errors';
import type { LedgerEntryRecord, PostedTransaction, TransactionRecord } from './domain/ledger.types';
import { LedgerRepository } from './repositories/ledger.repository';
import { ReceiptRepository } from './repositories/receipt.repository';

export interface ReceiptView {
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

@Injectable()
export class ReceiptService {
  constructor(
    private readonly receiptRepository: ReceiptRepository,
    private readonly ledgerRepository: LedgerRepository,
  ) {}

  async list(
    orgId: string,
    filter: { page: number; pageSize: number; issuedToMembershipId?: string },
  ): Promise<{ items: ReceiptView[]; total: number }> {
    const { items, total } = await this.receiptRepository.list(orgId, filter);
    return { items: items.map(this.toView), total };
  }

  async get(orgId: string, receiptId: string, membershipScope?: string): Promise<ReceiptView> {
    const record = await this.receiptRepository.findById(orgId, receiptId);
    if (!record || (membershipScope && record.issuedToMembershipId !== membershipScope)) {
      throw new ReceiptNotFoundError();
    }
    return this.toView(record);
  }

  /** Idempotent — returns an existing receipt when one already exists for the transaction. */
  async issueForTransaction(orgId: string, transactionId: string, issuedToMembershipId: string): Promise<ReceiptView> {
    const existing = await this.receiptRepository.findByTransactionId(orgId, transactionId);
    if (existing) return this.toView(existing);

    const txn = await this.ledgerRepository.findTransactionById(orgId, transactionId);
    if (!txn) {
      throw new TransactionNotFoundError();
    }

    const receiptNumber = await this.receiptRepository.nextReceiptNumber(orgId);
    const created = await this.receiptRepository.createTransactionReceipt(orgId, {
      transactionId,
      issuedToMembershipId,
      receiptNumber,
    });
    return this.toView(created);
  }

  private toView = (record: {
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
  }): ReceiptView => ({ ...record });
}

@Injectable()
export class TransactionQueryService {
  constructor(private readonly ledgerRepository: LedgerRepository) {}

  async list(orgId: string, filter: { page: number; pageSize: number }) {
    const { items, total } = await this.ledgerRepository.listTransactions(orgId, filter);
    return { items: items.map(this.toView), total };
  }

  async get(orgId: string, transactionId: string): Promise<TransactionView> {
    const record = await this.ledgerRepository.findTransactionById(orgId, transactionId);
    if (!record) {
      throw new TransactionNotFoundError();
    }
    return this.toView(record);
  }

  async listLedgerEntries(orgId: string, transactionId: string): Promise<LedgerEntryView[]> {
    await this.get(orgId, transactionId);
    const entries = await this.ledgerRepository.listLedgerEntriesForTransaction(orgId, transactionId);
    return entries.map(this.toLedgerEntryView);
  }

  private toView = (record: PostedTransaction | TransactionRecord): TransactionView => ({
    id: record.id,
    orgId: record.orgId,
    transactionType: record.transactionType,
    description: record.description,
    idempotencyKey: record.idempotencyKey,
    initiatedBy: record.initiatedBy,
    occurredAt: record.occurredAt,
    createdAt: 'createdAt' in record ? record.createdAt : record.occurredAt,
  });

  private toLedgerEntryView = (record: LedgerEntryRecord): LedgerEntryView => ({
    id: record.id,
    orgId: record.orgId,
    transactionId: record.transactionId,
    accountId: record.accountId,
    direction: record.direction,
    amount: Number(record.amount),
    createdAt: record.createdAt,
  });
}

export interface TransactionView {
  id: string;
  orgId: string;
  transactionType: string;
  description: string | null;
  idempotencyKey: string;
  initiatedBy: string;
  occurredAt: Date;
  createdAt: Date;
}

export interface LedgerEntryView {
  id: string;
  orgId: string;
  transactionId: string;
  accountId: string;
  direction: string;
  amount: number;
  createdAt: Date;
}
