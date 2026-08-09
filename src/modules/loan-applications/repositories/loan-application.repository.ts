import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { LoanApplicationRecord } from '../domain/loan-application.types';

export interface ListLoanApplicationsFilter {
  /** Set when the caller is a member — restricts the list to their own applications. */
  membershipId?: string;
  page: number;
  pageSize: number;
}

export interface CreateLoanApplicationInput {
  orgId: string;
  membershipId: string;
  requestedAmount: bigint;
  purpose: string;
  interestRate?: number;
  termMonths?: number;
}

@Injectable()
export class LoanApplicationRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListLoanApplicationsFilter): Promise<{ items: LoanApplicationRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = { orgId, ...(filter.membershipId ? { membershipId: filter.membershipId } : {}) };
    const [rows, total] = await Promise.all([
      tx.loanApplication.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.loanApplication.count({ where }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  async findById(orgId: string, id: string): Promise<LoanApplicationRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanApplication.findFirst({ where: { id, orgId } });
    return row ? this.toRecord(row) : null;
  }

  async create(input: CreateLoanApplicationInput): Promise<LoanApplicationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanApplication.create({
      data: {
        orgId: input.orgId,
        membershipId: input.membershipId,
        requestedAmount: input.requestedAmount,
        purpose: input.purpose,
        interestRate: input.interestRate ?? null,
        termMonths: input.termMonths ?? null,
      },
    });
    return this.toRecord(row);
  }

  async markApproved(id: string, reviewedByUserId: string, resultingTransactionId: string, decisionReason?: string): Promise<LoanApplicationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanApplication.update({
      where: { id },
      data: { status: 'approved', reviewedByUserId, reviewedAt: new Date(), resultingTransactionId, decisionReason: decisionReason ?? null },
    });
    return this.toRecord(row);
  }

  async markRejected(id: string, reviewedByUserId: string, decisionReason: string): Promise<LoanApplicationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanApplication.update({
      where: { id },
      data: { status: 'rejected', reviewedByUserId, reviewedAt: new Date(), decisionReason },
    });
    return this.toRecord(row);
  }

  /** For the credit summary shown to reviewers — see LoanApplicationsService.buildCreditSummary. */
  async findMembershipJoinedAt(membershipId: string): Promise<Date | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.membership.findUnique({ where: { id: membershipId }, select: { joinedAt: true } });
    return row?.joinedAt ?? null;
  }

  async countPaymentClaimsByStatus(membershipId: string, status: string): Promise<number> {
    const tx = this.tenantContext.getClient();
    return tx.paymentClaim.count({ where: { membershipId, status } });
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    membershipId: string;
    requestedAmount: bigint;
    purpose: string;
    interestRate: Prisma.Decimal | null;
    termMonths: number | null;
    status: string;
    decisionReason: string | null;
    reviewedByUserId: string | null;
    reviewedAt: Date | null;
    resultingTransactionId: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): LoanApplicationRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId,
      requestedAmount: row.requestedAmount,
      purpose: row.purpose,
      interestRate: row.interestRate ? row.interestRate.toNumber() : null,
      termMonths: row.termMonths,
      status: row.status as LoanApplicationRecord['status'],
      decisionReason: row.decisionReason,
      reviewedByUserId: row.reviewedByUserId,
      reviewedAt: row.reviewedAt,
      resultingTransactionId: row.resultingTransactionId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
