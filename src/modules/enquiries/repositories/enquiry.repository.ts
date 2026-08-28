import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import type { EnquiryListItemRecord, EnquiryRecord, EnquiryReplyRecord, EnquiryStatus } from '../domain/enquiry.types';

export interface ListEnquiriesFilter {
  orgId?: string;
  status?: EnquiryStatus;
  page: number;
  pageSize: number;
}

const detailInclude = {
  org: { select: { name: true } },
  submittedByUser: { select: { fullName: true } },
  replies: {
    orderBy: { createdAt: 'asc' as const },
    include: { authorUser: { select: { fullName: true } } },
  },
} satisfies Prisma.EnquiryInclude;

type EnquiryWithDetail = Prisma.EnquiryGetPayload<{ include: typeof detailInclude }>;

/**
 * Takes an explicit Prisma client (org-scoped `tenantContext.getClient()`, or
 * `platformBypass` for the cross-org platform-side controller) rather than
 * injecting one — same shape as OrganisationStaffRepository, which needs the
 * same org-scoped/platform-scoped duality.
 */
@Injectable()
export class EnquiryRepository {
  async create(
    tx: Prisma.TransactionClient,
    input: { orgId: string; submittedByUserId: string; subject: string; message: string },
  ): Promise<EnquiryRecord> {
    const row = await tx.enquiry.create({
      data: {
        orgId: input.orgId,
        submittedByUserId: input.submittedByUserId,
        subject: input.subject,
        message: input.message,
      },
      include: detailInclude,
    });
    return this.toRecord(row);
  }

  async list(tx: Prisma.TransactionClient, filter: ListEnquiriesFilter): Promise<{ items: EnquiryListItemRecord[]; total: number }> {
    const where: Prisma.EnquiryWhereInput = {
      ...(filter.orgId ? { orgId: filter.orgId } : {}),
      ...(filter.status ? { status: filter.status } : {}),
    };
    const [rows, total] = await Promise.all([
      tx.enquiry.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        include: {
          org: { select: { name: true } },
          submittedByUser: { select: { fullName: true } },
          _count: { select: { replies: true } },
          replies: { orderBy: { createdAt: 'desc' as const }, take: 1, select: { isStaffReply: true } },
        },
      }),
      tx.enquiry.count({ where }),
    ]);
    return {
      items: rows.map((row) => ({
        id: row.id,
        orgId: row.orgId,
        orgName: row.org.name,
        submittedByName: row.submittedByUser.fullName,
        subject: row.subject,
        status: row.status as EnquiryStatus,
        replyCount: row._count.replies,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        awaitingStaffReply: row.replies.length === 0 ? true : !row.replies[0].isStaffReply,
      })),
      total,
    };
  }

  async findById(tx: Prisma.TransactionClient, id: string, orgId?: string): Promise<EnquiryRecord | null> {
    const row = await tx.enquiry.findFirst({
      where: { id, ...(orgId ? { orgId } : {}) },
      include: detailInclude,
    });
    return row ? this.toRecord(row) : null;
  }

  async addReply(
    tx: Prisma.TransactionClient,
    input: { orgId: string; enquiryId: string; authorUserId: string; isStaffReply: boolean; message: string },
  ): Promise<EnquiryRecord> {
    await tx.enquiryReply.create({
      data: {
        orgId: input.orgId,
        enquiryId: input.enquiryId,
        authorUserId: input.authorUserId,
        isStaffReply: input.isStaffReply,
        message: input.message,
      },
    });
    // Bump updatedAt so the list's "most recently active" ordering reflects the reply.
    const row = await tx.enquiry.update({
      where: { id: input.enquiryId },
      data: { updatedAt: new Date() },
      include: detailInclude,
    });
    return this.toRecord(row);
  }

  async updateStatus(tx: Prisma.TransactionClient, id: string, status: EnquiryStatus): Promise<EnquiryRecord> {
    const row = await tx.enquiry.update({ where: { id }, data: { status }, include: detailInclude });
    return this.toRecord(row);
  }

  private toRecord(row: EnquiryWithDetail): EnquiryRecord {
    const replies = row.replies.map(
      (reply): EnquiryReplyRecord => ({
        id: reply.id,
        enquiryId: reply.enquiryId,
        authorUserId: reply.authorUserId,
        authorName: reply.authorUser.fullName,
        isStaffReply: reply.isStaffReply,
        message: reply.message,
        createdAt: reply.createdAt,
      }),
    );
    const last = replies[replies.length - 1];
    return {
      id: row.id,
      orgId: row.orgId,
      orgName: row.org.name,
      submittedByUserId: row.submittedByUserId,
      submittedByName: row.submittedByUser.fullName,
      subject: row.subject,
      message: row.message,
      status: row.status as EnquiryStatus,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      replies,
      awaitingStaffReply: !last ? true : !last.isStaffReply,
    };
  }
}
