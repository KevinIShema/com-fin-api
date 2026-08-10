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

  async markOverdue(orgId: string, before: Date): Promise<number> {
    const tx = this.tenantContext.getClient();
    const result = await tx.memberObligation.updateMany({
      where: { orgId, status: 'pending', dueDate: { lt: before } },
      data: { status: 'overdue' },
    });
    return result.count;
  }

  async markPaid(_orgId: string, id: string, transactionId: string): Promise<MemberObligationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberObligation.update({
      where: { id },
      data: { status: 'paid', paidTransactionId: transactionId },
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
