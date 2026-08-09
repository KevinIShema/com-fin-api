import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { NotificationCategory, NotificationRecord } from '../domain/notification.types';

export interface CreateNotificationInput {
  membershipId: string;
  category: NotificationCategory;
  title: string;
  body: string;
}

@Injectable()
export class NotificationRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async listForMembership(orgId: string, membershipId: string): Promise<NotificationRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.notification.findMany({
      where: { orgId, membershipId },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    return rows.map(this.toRecord);
  }

  async findById(orgId: string, id: string): Promise<NotificationRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.notification.findFirst({ where: { id, orgId } });
    return row ? this.toRecord(row) : null;
  }

  async create(orgId: string, input: CreateNotificationInput): Promise<NotificationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.notification.create({
      data: { orgId, membershipId: input.membershipId, category: input.category, title: input.title, body: input.body },
    });
    return this.toRecord(row);
  }

  async markRead(id: string): Promise<NotificationRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.notification.update({ where: { id }, data: { readAt: new Date() } });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    membershipId: string;
    category: string;
    title: string;
    body: string;
    createdAt: Date;
    readAt: Date | null;
  }): NotificationRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId,
      category: row.category as NotificationCategory,
      title: row.title,
      body: row.body,
      createdAt: row.createdAt,
      readAt: row.readAt,
    };
  }
}
