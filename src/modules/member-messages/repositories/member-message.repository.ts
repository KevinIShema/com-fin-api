import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { MemberMessageRecord } from '../domain/member-message.types';

export interface ListMemberMessagesFilter {
  /** Set when the caller is a member — restricts the list to their own messages. */
  membershipId?: string;
  status?: string;
  page: number;
  pageSize: number;
}

export interface CreateMemberMessageInput {
  orgId: string;
  membershipId: string;
  meetingId?: string;
  subject: string;
  body: string;
  submittedByUserId: string;
}

@Injectable()
export class MemberMessageRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListMemberMessagesFilter): Promise<{ items: MemberMessageRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = {
      orgId,
      ...(filter.membershipId ? { membershipId: filter.membershipId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [rows, total] = await Promise.all([
      tx.memberMessage.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      tx.memberMessage.count({ where }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  async findById(orgId: string, id: string): Promise<MemberMessageRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberMessage.findFirst({ where: { id, orgId } });
    return row ? this.toRecord(row) : null;
  }

  async create(input: CreateMemberMessageInput): Promise<MemberMessageRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberMessage.create({
      data: {
        orgId: input.orgId,
        membershipId: input.membershipId,
        meetingId: input.meetingId ?? null,
        subject: input.subject,
        body: input.body,
        submittedByUserId: input.submittedByUserId,
      },
    });
    return this.toRecord(row);
  }

  async markResolved(id: string, resolvedByUserId: string, resolutionNote: string, status: 'resolved' | 'dismissed'): Promise<MemberMessageRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberMessage.update({
      where: { id },
      data: { status, resolvedByUserId, resolvedAt: new Date(), resolutionNote },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    membershipId: string;
    meetingId: string | null;
    subject: string;
    body: string;
    status: string;
    submittedByUserId: string;
    resolvedByUserId: string | null;
    resolvedAt: Date | null;
    resolutionNote: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): MemberMessageRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId,
      meetingId: row.meetingId,
      subject: row.subject,
      body: row.body,
      status: row.status as MemberMessageRecord['status'],
      submittedByUserId: row.submittedByUserId,
      resolvedByUserId: row.resolvedByUserId,
      resolvedAt: row.resolvedAt,
      resolutionNote: row.resolutionNote,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
