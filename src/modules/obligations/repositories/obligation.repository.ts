import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { CreateObligationInput, MemberObligationRecord, ObligationStatus } from '../domain/obligation.types';

export interface ListObligationsFilter {
  membershipId?: string;
  status?: ObligationStatus | ObligationStatus[];
  page: number;
  pageSize: number;
}

@Injectable()
export class ObligationRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async create(orgId: string, input: CreateObligationInput): Promise<MemberObligationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.create({
      data: {
        orgId,
        membershipId: input.membershipId,
        obligationType: input.obligationType,
        sourceType: input.sourceType,
        sourceId: input.sourceId ?? null,
        amount: BigInt(input.amount),
        dueDate: input.dueDate ?? null,
        description: input.description ?? null,
        policySnapshot: (input.policySnapshot as Prisma.InputJsonValue | undefined) ?? undefined,
        status: 'pending',
      },
    });
    return this.toRecord(row);
  }

  async findById(orgId: string, id: string): Promise<MemberObligationRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.findFirst({ where: { orgId, id } });
    return row ? this.toRecord(row) : null;
  }

  async findExisting(orgId: string, membershipId: string, sourceType: string, sourceId: string, obligationType: string) {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.findFirst({
      where: { orgId, membershipId, sourceType, sourceId, obligationType, status: { in: ['pending', 'overdue'] } },
    });
    return row ? this.toRecord(row) : null;
  }

  async list(orgId: string, filter: ListObligationsFilter): Promise<{ items: MemberObligationRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = {
      orgId,
      ...(filter.membershipId ? { membershipId: filter.membershipId } : {}),
      ...(filter.status
        ? { status: Array.isArray(filter.status) ? { in: filter.status } : filter.status }
        : {}),
    };
    const [rows, total] = await Promise.all([
      tx.memberObligation.findMany({
        where,
        orderBy: [{ dueDate: 'asc' }, { createdAt: 'desc' }],
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.memberObligation.count({ where }),
    ]);
    return { items: rows.map((row) => this.toRecord(row)), total };
  }

  /** `onlyType`/`excludeType` let callers apply a different grace cutoff to loan installments than to every other obligation type — see ObligationsService.markOverdue(). */
  async markOverdue(orgId: string, before: Date, onlyType?: string, excludeType?: string): Promise<number> {
    const tx = this.tenantContext.getClient();
    const result = await tx.memberObligation.updateMany({
      where: {
        orgId,
        status: 'pending',
        dueDate: { lt: before },
        ...(onlyType ? { obligationType: onlyType } : {}),
        ...(excludeType ? { obligationType: { not: excludeType } } : {}),
      },
      data: { status: 'overdue' },
    });
    return result.count;
  }

  /** The single oldest unpaid loan installment due date for a member — used to compute "days overdue" for both the block-new-loan check and enforcement-ladder tiers. */
  async findOldestOpenLoanInstallmentDueDate(orgId: string, membershipId: string): Promise<Date | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.findFirst({
      where: {
        orgId,
        membershipId,
        obligationType: 'loan_installment',
        status: { in: ['pending', 'overdue'] },
        dueDate: { not: null },
      },
      orderBy: { dueDate: 'asc' },
      select: { dueDate: true },
    });
    return row?.dueDate ?? null;
  }

  /** Every org's open loan installments past their due date — the enforcement cron's per-org input. */
  async listOverdueLoanInstallments(orgId: string, now: Date): Promise<MemberObligationRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.memberObligation.findMany({
      where: {
        orgId,
        obligationType: 'loan_installment',
        status: { in: ['pending', 'overdue'] },
        dueDate: { lt: now },
      },
    });
    return rows.map((row) => this.toRecord(row));
  }

  /**
   * Merges `tierKey` into `policySnapshot.firedTiers` (idempotency for the
   * enforcement cron — a tier only ever fires once per obligation, however
   * many times the cron runs). Read-modify-write is fine here: this only ever
   * runs from the low-frequency, single-process daily cron, never concurrently
   * with itself.
   */
  async recordFiredTier(id: string, tierKey: string): Promise<void> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.findUniqueOrThrow({ where: { id }, select: { policySnapshot: true } });
    const snapshot = (row.policySnapshot as Record<string, unknown> | null) ?? {};
    const firedTiers = Array.isArray(snapshot.firedTiers) ? (snapshot.firedTiers as string[]) : [];
    if (firedTiers.includes(tierKey)) return;
    await tx.memberObligation.update({
      where: { id },
      data: { policySnapshot: { ...snapshot, firedTiers: [...firedTiers, tierKey] } as Prisma.InputJsonValue },
    });
  }

  async markPaid(_orgId: string, id: string, transactionId: string, paidAmount: bigint): Promise<MemberObligationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.update({
      where: { id },
      data: { status: 'paid', paidTransactionId: transactionId, paidAmount },
    });
    return this.toRecord(row);
  }

  /** Every open (pending/overdue) installment for one specific loan, oldest due date first — the waterfall order a repayment is applied in. */
  async listOpenInstallmentsForLoan(
    orgId: string,
    membershipId: string,
    loanApplicationId: string,
  ): Promise<MemberObligationRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.memberObligation.findMany({
      where: {
        orgId,
        membershipId,
        obligationType: 'loan_installment',
        sourceType: 'loan_application',
        sourceId: loanApplicationId,
        status: { in: ['pending', 'overdue'] },
      },
      orderBy: { dueDate: 'asc' },
    });
    return rows.map((row) => this.toRecord(row));
  }

  /** Full schedule for one loan (every status), oldest due date first — staff issued-loan status. */
  async listInstallmentsForLoan(
    orgId: string,
    membershipId: string,
    loanApplicationId: string,
  ): Promise<MemberObligationRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.memberObligation.findMany({
      where: {
        orgId,
        membershipId,
        obligationType: 'loan_installment',
        sourceType: 'loan_application',
        sourceId: loanApplicationId,
      },
      orderBy: [{ dueDate: 'asc' }, { createdAt: 'asc' }],
    });
    return rows.map((row) => this.toRecord(row));
  }

  /**
   * Adds `amount` to this obligation's paid-so-far total, flipping it to
   * 'paid' once fully covered. Used for partial/waterfall payment
   * application (ObligationsService.applyLoanRepayment) — separate from
   * markPaid, which is the single-obligation "pay the whole thing now" path.
   */
  async applyPayment(id: string, amount: bigint): Promise<MemberObligationRecord> {
    const tx = this.tenantContext.getClient();
    const existing = await tx.memberObligation.findUniqueOrThrow({ where: { id } });
    const paidAmount = existing.paidAmount + amount;
    const status = paidAmount >= existing.amount ? 'paid' : existing.status;
    const row = await tx.memberObligation.update({
      where: { id },
      data: { paidAmount, status },
    });
    return this.toRecord(row);
  }

  async markWaived(_orgId: string, id: string, waivedByUserId: string): Promise<MemberObligationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.update({
      where: { id },
      data: { status: 'waived', waivedByUserId, waivedAt: new Date() },
    });
    return this.toRecord(row);
  }

  /** Restores a waived installment/fine so it can be collected again. Remaining amount decides pending vs overdue. */
  async markUnwaived(id: string, status: 'pending' | 'overdue'): Promise<MemberObligationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.update({
      where: { id },
      data: { status, waivedByUserId: null, waivedAt: null },
    });
    return this.toRecord(row);
  }

  async countByStatus(orgId: string, status: ObligationStatus | ObligationStatus[]): Promise<number> {
    const tx = this.tenantContext.getClient();
    return tx.memberObligation.count({
      where: { orgId, status: Array.isArray(status) ? { in: status } : status },
    });
  }

  async sumOpenAmount(orgId: string): Promise<bigint> {
    const tx = this.tenantContext.getClient();
    const agg = await tx.memberObligation.aggregate({
      where: { orgId, status: { in: ['pending', 'overdue'] } },
      _sum: { amount: true },
    });
    return agg._sum.amount ?? 0n;
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    membershipId: string;
    obligationType: string;
    sourceType: string;
    sourceId: string | null;
    amount: bigint;
    paidAmount: bigint;
    dueDate: Date | null;
    status: string;
    description: string | null;
    policySnapshot: unknown;
    paidTransactionId: string | null;
    waivedByUserId: string | null;
    waivedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
  }): MemberObligationRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId,
      obligationType: row.obligationType as MemberObligationRecord['obligationType'],
      sourceType: row.sourceType,
      sourceId: row.sourceId,
      amount: row.amount,
      paidAmount: row.paidAmount,
      dueDate: row.dueDate,
      status: row.status as MemberObligationRecord['status'],
      description: row.description,
      policySnapshot: (row.policySnapshot as Record<string, unknown> | null) ?? null,
      paidTransactionId: row.paidTransactionId,
      waivedByUserId: row.waivedByUserId,
      waivedAt: row.waivedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
