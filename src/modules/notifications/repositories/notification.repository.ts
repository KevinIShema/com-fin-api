import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';

export type NotificationCategory =
  | 'payment_confirmation'
  | 'contribution_reminder'
  | 'meeting_reminder'
  | 'announcement'
  | 'loan_overdue';

export interface NotificationRecord {
  id: string;
  orgId: string;
  membershipId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  readAt: Date | null;
  createdAt: Date;
}

export interface NotificationPreferenceRecord {
  paymentConfirmations: boolean;
  contributionReminders: boolean;
  meetingReminders: boolean;
  announcements: boolean;
}

const DEFAULT_PREFERENCES: NotificationPreferenceRecord = {
  paymentConfirmations: true,
  contributionReminders: true,
  meetingReminders: true,
  announcements: true,
};

@Injectable()
export class NotificationRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async listForMember(orgId: string, membershipId: string): Promise<NotificationRecord[]> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const rows = await tx.notification.findMany({
        where: { orgId, membershipId },
        orderBy: { createdAt: 'desc' },
        take: 100,
      });
      return rows.map(this.toNotificationRecord);
    });
  }

  async markAsRead(orgId: string, membershipId: string, notificationId: string): Promise<NotificationRecord | null> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const existing = await tx.notification.findFirst({
        where: { id: notificationId, orgId, membershipId },
      });
      if (!existing) return null;
      if (existing.readAt) return this.toNotificationRecord(existing);
      const row = await tx.notification.update({
        where: { id: notificationId },
        data: { readAt: new Date() },
      });
      return this.toNotificationRecord(row);
    });
  }

  async markAllAsRead(orgId: string, membershipId: string): Promise<number> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const result = await tx.notification.updateMany({
        where: { orgId, membershipId, readAt: null },
        data: { readAt: new Date() },
      });
      return result.count;
    });
  }

  async create(
    orgId: string,
    input: { membershipId: string; category: NotificationCategory; title: string; body: string },
  ): Promise<NotificationRecord> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const row = await tx.notification.create({
        data: {
          orgId,
          membershipId: input.membershipId,
          category: input.category,
          title: input.title,
          body: input.body,
        },
      });
      return this.toNotificationRecord(row);
    });
  }

  async registerDevice(orgId: string, membershipId: string, expoPushToken: string): Promise<void> {
    await this.tenantContext.withOrgScope(orgId, async (tx) => {
      await tx.notificationDevice.upsert({
        where: { orgId_membershipId_expoPushToken: { orgId, membershipId, expoPushToken } },
        create: { orgId, membershipId, expoPushToken },
        update: { updatedAt: new Date() },
      });
    });
  }

  async unregisterDevice(orgId: string, membershipId: string, expoPushToken?: string): Promise<void> {
    await this.tenantContext.withOrgScope(orgId, async (tx) => {
      await tx.notificationDevice.deleteMany({
        where: { orgId, membershipId, ...(expoPushToken ? { expoPushToken } : {}) },
      });
    });
  }

  async listDeviceTokens(orgId: string, membershipId: string): Promise<string[]> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const rows = await tx.notificationDevice.findMany({ where: { orgId, membershipId } });
      return rows.map((row) => row.expoPushToken);
    });
  }

  async getPreferences(orgId: string, membershipId: string): Promise<NotificationPreferenceRecord> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const row = await tx.notificationPreference.findFirst({ where: { orgId, membershipId } });
      return row
        ? {
            paymentConfirmations: row.paymentConfirmations,
            contributionReminders: row.contributionReminders,
            meetingReminders: row.meetingReminders,
            announcements: row.announcements,
          }
        : DEFAULT_PREFERENCES;
    });
  }

  async updatePreferences(
    orgId: string,
    membershipId: string,
    prefs: NotificationPreferenceRecord,
  ): Promise<NotificationPreferenceRecord> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const row = await tx.notificationPreference.upsert({
        where: { orgId_membershipId: { orgId, membershipId } },
        create: {
          orgId,
          membershipId,
          paymentConfirmations: prefs.paymentConfirmations,
          contributionReminders: prefs.contributionReminders,
          meetingReminders: prefs.meetingReminders,
          announcements: prefs.announcements,
        },
        update: {
          paymentConfirmations: prefs.paymentConfirmations,
          contributionReminders: prefs.contributionReminders,
          meetingReminders: prefs.meetingReminders,
          announcements: prefs.announcements,
        },
      });
      return {
        paymentConfirmations: row.paymentConfirmations,
        contributionReminders: row.contributionReminders,
        meetingReminders: row.meetingReminders,
        announcements: row.announcements,
      };
    });
  }

  async listActiveMemberIds(orgId: string): Promise<string[]> {
    return this.tenantContext.withOrgScope(orgId, async (tx) => {
      const rows = await tx.membership.findMany({
        where: { orgId, status: 'active' },
        select: { id: true },
      });
      return rows.map((row) => row.id);
    });
  }

  private toNotificationRecord(row: {
    id: string;
    orgId: string;
    // Nullable since 20260826123000_user_scoped_notifications (user-scoped
    // rows carry userId instead) — the member-facing repo only ever reads
    // org+membership rows, so it's non-null in practice here.
    membershipId: string | null;
    category: string;
    title: string;
    body: string;
    readAt: Date | null;
    createdAt: Date;
  }): NotificationRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId ?? '',
      category: row.category as NotificationCategory,
      title: row.title,
      body: row.body,
      readAt: row.readAt,
      createdAt: row.createdAt,
    };
  }
}
