import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type {
  MemberMessageListItemRecord,
  MemberMessageRecord,
  MemberMessageReplyRecord,
  MemberMessageStatus,
} from '../domain/member-message.types';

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

const detailInclude = {
  replies: {
    orderBy: { createdAt: 'asc' as const },
    include: { authorUser: { select: { fullName: true } } },
  },
} satisfies Prisma.MemberMessageInclude;

type MemberMessageWithDetail = Prisma.MemberMessageGetPayload<{ include: typeof detailInclude }>;

@Injectable()
export class MemberMessageRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListMemberMessagesFilter): Promise<{ items: MemberMessageListItemRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const where = {
      orgId,
      ...(filter.membershipId ? { membershipId: filter.membershipId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [rows, total] = await Promise.all([
      tx.memberMessage.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        include: {
          _count: { select: { replies: true } },
          replies: { orderBy: { createdAt: 'desc' as const }, take: 1, select: { isStaffReply: true } },
        },
      }),
      tx.memberMessage.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        ...this.baseFields(row),
        replyCount: row._count.replies,
        awaitingStaffReply: row.replies.length === 0 ? true : !row.replies[0].isStaffReply,
      })),
      total,
    };
  }

  async findById(orgId: string, id: string): Promise<MemberMessageRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberMessage.findFirst({ where: { id, orgId }, include: detailInclude });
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
      include: detailInclude,
    });
    return this.toRecord(row);
  }

  async addReply(input: {
    orgId: string;
    memberMessageId: string;
    authorUserId: string;
    isStaffReply: boolean;
    message: string;
  }): Promise<MemberMessageRecord> {
    const tx = this.tenantContext.getClient();
    await tx.memberMessageReply.create({
      data: {
        orgId: input.orgId,
        memberMessageId: input.memberMessageId,
        authorUserId: input.authorUserId,
        isStaffReply: input.isStaffReply,
        message: input.message,
      },
    });
    // Bump updatedAt so the list's "most recently active" ordering reflects the reply.
    const row = await tx.memberMessage.update({
      where: { id: input.memberMessageId },
      data: { updatedAt: new Date() },
      include: detailInclude,
    });
    return this.toRecord(row);
  }

  async updateStatus(id: string, status: MemberMessageStatus, resolvedByUserId: string): Promise<MemberMessageRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.memberMessage.update({
      where: { id },
      data: {
        status,
        ...(status === 'pending' ? { resolvedByUserId: null, resolvedAt: null } : { resolvedByUserId, resolvedAt: new Date() }),
      },
      include: detailInclude,
    });
    return this.toRecord(row);
  }

  private baseFields(row: {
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
    createdAt: Date;
    updatedAt: Date;
  }): Omit<MemberMessageRecord, 'replies' | 'awaitingStaffReply'> {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId,
      meetingId: row.meetingId,
      subject: row.subject,
      body: row.body,
      status: row.status as MemberMessageStatus,
      submittedByUserId: row.submittedByUserId,
      resolvedByUserId: row.resolvedByUserId,
      resolvedAt: row.resolvedAt,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  private toRecord(row: MemberMessageWithDetail): MemberMessageRecord {
    const replies: MemberMessageReplyRecord[] = row.replies.map((reply) => ({
      id: reply.id,
      memberMessageId: reply.memberMessageId,
      authorUserId: reply.authorUserId,
      authorName: reply.authorUser.fullName,
      isStaffReply: reply.isStaffReply,
      message: reply.message,
      createdAt: reply.createdAt,
    }));
    const last = replies[replies.length - 1];
    return {
      ...this.baseFields(row),
      replies,
      awaitingStaffReply: !last ? true : !last.isStaffReply,
    };
  }
}
