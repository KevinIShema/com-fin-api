import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { LoanApplicationRecord } from '../domain/loan-application.types';

export interface ListLoanApplicationsFilter {
  /** Set when the caller is a member — restricts the list to their own applications. */
  membershipId?: string;
  status?: string;
  /** Set to the requesting officer's userId to show only under-review apps they haven't voted on. */
  awaitingMyVoteUserId?: string;
  /** Free-text search on the applicant's name or the loan purpose. */
  q?: string;
  appliedAfter?: string;
  appliedBefore?: string;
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
    const where: Prisma.LoanApplicationWhereInput = {
      orgId,
      ...(filter.membershipId ? { membershipId: filter.membershipId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.awaitingMyVoteUserId
        ? {
            status: { in: ['pending', 'under_review'] },
            votes: { none: { voterUserId: filter.awaitingMyVoteUserId } },
          }
        : {}),
      ...(filter.q
        ? {
            OR: [
              { purpose: { contains: filter.q, mode: 'insensitive' as const } },
              { membership: { user: { fullName: { contains: filter.q, mode: 'insensitive' as const } } } },
            ],
          }
        : {}),
      ...(filter.appliedAfter || filter.appliedBefore
        ? {
            createdAt: {
              ...(filter.appliedAfter ? { gte: new Date(filter.appliedAfter) } : {}),
              // "on or before" a date-only string means through the end of that day.
              ...(filter.appliedBefore
                ? { lt: new Date(new Date(filter.appliedBefore).getTime() + 24 * 60 * 60 * 1000) }
                : {}),
            },
          }
        : {}),
    };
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

  async listRepaymentsForApplication(
    orgId: string,
    loanApplicationId: string,
  ): Promise<
    {
      id: string;
      amount: bigint;
      method: string;
      reference: string | null;
      status: string;
      createdAt: Date;
      reviewedAt: Date | null;
    }[]
  > {
    const tx = this.tenantContext.getClient();
    return tx.loanRepayment.findMany({
      where: { orgId, loanApplicationId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        amount: true,
        method: true,
        reference: true,
        status: true,
        createdAt: true,
        reviewedAt: true,
      },
    });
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

  /**
   * Single-approver path: approval and disbursement in one write. Status
   * stays 'approved' (not 'disbursed') for backward compatibility — every
   * existing consumer treats 'approved' as "loan is live". 'disbursed' only
   * appears in committee-voting orgs, where approval and disbursement are
   * separate steps.
   */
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

  async setStatus(
    id: string,
    status: string,
    extra?: { reviewedByUserId?: string; decisionReason?: string; resultingTransactionId?: string },
  ): Promise<LoanApplicationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanApplication.update({
      where: { id },
      data: {
        status,
        ...(extra?.reviewedByUserId ? { reviewedByUserId: extra.reviewedByUserId, reviewedAt: new Date() } : {}),
        ...(extra?.decisionReason !== undefined ? { decisionReason: extra.decisionReason } : {}),
        ...(extra?.resultingTransactionId ? { resultingTransactionId: extra.resultingTransactionId } : {}),
      },
    });
    return this.toRecord(row);
  }

  /** Snapshot the voting requirements the first time a vote is cast. */
  async snapshotVoterRequirements(id: string, requiredApprovals: number, eligibleVoterCount: number): Promise<void> {
    const tx = this.tenantContext.getClient();
    await tx.loanApplication.update({
      where: { id },
      data: { status: 'under_review', requiredApprovals, eligibleVoterCount },
    });
  }

  /** Active staff for the org — the loan-committee electorate. */
  async countActiveStaff(orgId: string): Promise<number> {
    const tx = this.tenantContext.getClient();
    return tx.organisationStaff.count({ where: { orgId, status: 'active' } });
  }

  /**
   * Auto-expire committee applications still un-decided past their cutoff.
   * Returns the affected applications so the caller can notify each borrower.
   */
  async expireStaleApplications(
    orgId: string,
    submittedBefore: Date,
  ): Promise<{ id: string; membershipId: string }[]> {
    const tx = this.tenantContext.getClient();
    const stale = await tx.loanApplication.findMany({
      where: { orgId, status: { in: ['pending', 'under_review'] }, createdAt: { lt: submittedBefore } },
      select: { id: true, membershipId: true },
    });
    if (stale.length === 0) return [];
    await tx.loanApplication.updateMany({
      where: { id: { in: stale.map((a) => a.id) } },
      data: { status: 'expired', reviewedAt: new Date(), decisionReason: 'Expired without a decision.' },
    });
    return stale;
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
    requiredApprovals: number | null;
    eligibleVoterCount: number | null;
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
      requiredApprovals: row.requiredApprovals,
      eligibleVoterCount: row.eligibleVoterCount,
      resultingTransactionId: row.resultingTransactionId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
