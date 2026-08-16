import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { PaymentClaimRecord } from '../domain/pending-contribution.types';

export interface ListPaymentClaimsFilter {
  /** Set when the caller is a member — restricts the list to their own claims. */
  membershipId?: string;
  status?: string;
  page: number;
  pageSize: number;
}

export interface CreatePaymentClaimInput {
  orgId: string;
  membershipId: string;
  contributionScheduleId?: string;
  claimedAmount: bigint;
  method: string;
  reference?: string;
  notes?: string;
  idempotencyKey: string;
  submittedByUserId: string;
}

@Injectable()
export class PaymentClaimRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListPaymentClaimsFilter): Promise<{ items: PaymentClaimRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = {
      orgId,
      ...(filter.membershipId ? { membershipId: filter.membershipId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [rows, total] = await Promise.all([
      tx.paymentClaim.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.paymentClaim.count({ where }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  async findById(orgId: string, id: string): Promise<PaymentClaimRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.paymentClaim.findFirst({ where: { id, orgId } });
    return row ? this.toRecord(row) : null;
  }

  async findByIdempotencyKey(orgId: string, idempotencyKey: string): Promise<PaymentClaimRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.paymentClaim.findFirst({ where: { orgId, idempotencyKey } });
    return row ? this.toRecord(row) : null;
  }

  async create(input: CreatePaymentClaimInput): Promise<PaymentClaimRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.paymentClaim.create({
      data: {
        orgId: input.orgId,
        membershipId: input.membershipId,
        contributionScheduleId: input.contributionScheduleId ?? null,
        claimedAmount: input.claimedAmount,
        method: input.method,
        reference: input.reference ?? null,
        notes: input.notes ?? null,
        idempotencyKey: input.idempotencyKey,
        submittedByUserId: input.submittedByUserId,
      },
    });
    return this.toRecord(row);
  }

  async markVerified(id: string, reviewedByUserId: string, resultingTransactionId: string): Promise<PaymentClaimRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.paymentClaim.update({
      where: { id },
      data: { status: 'verified', reviewedByUserId, reviewedAt: new Date(), resultingTransactionId },
    });
    return this.toRecord(row);
  }

  async markRejected(id: string, reviewedByUserId: string, rejectionReason: string): Promise<PaymentClaimRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.paymentClaim.update({
      where: { id },
      data: { status: 'rejected', reviewedByUserId, reviewedAt: new Date(), rejectionReason },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    membershipId: string;
    contributionScheduleId: string | null;
    claimedAmount: bigint;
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
  }): PaymentClaimRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId,
      contributionScheduleId: row.contributionScheduleId,
      claimedAmount: row.claimedAmount,
      method: row.method as PaymentClaimRecord['method'],
      reference: row.reference,
      notes: row.notes,
      idempotencyKey: row.idempotencyKey,
      status: row.status as PaymentClaimRecord['status'],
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
