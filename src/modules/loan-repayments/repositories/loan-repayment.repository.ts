import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { LoanRepaymentRecord } from '../domain/loan-repayment.types';

export interface ListLoanRepaymentsFilter {
  /** Set when the caller is a member — restricts the list to their own repayments. */
  membershipId?: string;
  loanApplicationId?: string;
  page: number;
  pageSize: number;
}

export interface CreateLoanRepaymentInput {
  orgId: string;
  loanApplicationId: string;
  membershipId: string;
  amount: bigint;
  method: string;
  reference?: string;
  notes?: string;
  idempotencyKey: string;
  submittedByUserId: string;
}

@Injectable()
export class LoanRepaymentRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListLoanRepaymentsFilter): Promise<{ items: LoanRepaymentRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = {
      orgId,
      ...(filter.membershipId ? { membershipId: filter.membershipId } : {}),
      ...(filter.loanApplicationId ? { loanApplicationId: filter.loanApplicationId } : {}),
    };
    const [rows, total] = await Promise.all([
      tx.loanRepayment.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.loanRepayment.count({ where }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  async findById(orgId: string, id: string): Promise<LoanRepaymentRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanRepayment.findFirst({ where: { id, orgId } });
    return row ? this.toRecord(row) : null;
  }

  async findByIdempotencyKey(orgId: string, idempotencyKey: string): Promise<LoanRepaymentRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanRepayment.findFirst({ where: { orgId, idempotencyKey } });
    return row ? this.toRecord(row) : null;
  }

  async create(input: CreateLoanRepaymentInput): Promise<LoanRepaymentRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanRepayment.create({
      data: {
        orgId: input.orgId,
        loanApplicationId: input.loanApplicationId,
        membershipId: input.membershipId,
        amount: input.amount,
        method: input.method,
        reference: input.reference ?? null,
        notes: input.notes ?? null,
        idempotencyKey: input.idempotencyKey,
        submittedByUserId: input.submittedByUserId,
      },
    });
    return this.toRecord(row);
  }

  async markVerified(id: string, reviewedByUserId: string, resultingTransactionId: string): Promise<LoanRepaymentRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanRepayment.update({
      where: { id },
      data: { status: 'verified', reviewedByUserId, reviewedAt: new Date(), resultingTransactionId },
    });
    return this.toRecord(row);
  }

  async markRejected(id: string, reviewedByUserId: string, rejectionReason: string): Promise<LoanRepaymentRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanRepayment.update({
      where: { id },
      data: { status: 'rejected', reviewedByUserId, reviewedAt: new Date(), rejectionReason },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    loanApplicationId: string;
    membershipId: string;
    amount: bigint;
    method: string;
    reference: string | null;
    notes: string | null;
    idempotencyKey: string | null;
    status: string;
    submittedByUserId: string;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    rejectionReason: string | null;
    resultingTransactionId: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): LoanRepaymentRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      loanApplicationId: row.loanApplicationId,
      membershipId: row.membershipId,
      amount: row.amount,
      method: row.method as LoanRepaymentRecord['method'],
      reference: row.reference,
      notes: row.notes,
      idempotencyKey: row.idempotencyKey,
      status: row.status as LoanRepaymentRecord['status'],
      submittedByUserId: row.submittedByUserId,
      reviewedByUserId: row.reviewedByUserId,
      reviewedAt: row.reviewedAt,
      rejectionReason: row.rejectionReason,
      resultingTransactionId: row.resultingTransactionId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
