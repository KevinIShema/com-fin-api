import { Injectable, Logger } from '@nestjs/common';
import type { NotificationCategory, NotificationPreferenceRecord } from './repositories/notification.repository';
import { NotificationRepository } from './repositories/notification.repository';

@Injectable()
export class ExpoPushService {
  private readonly logger = new Logger(ExpoPushService.name);

  async send(tokens: string[], title: string, body: string): Promise<void> {
    if (tokens.length === 0) return;
    try {
      const response = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Accept-Encoding': 'gzip, deflate',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(
          tokens.map((to) => ({
            to,
            title,
            body,
            sound: 'default',
          })),
        ),
      });
      if (!response.ok) {
        this.logger.warn(`Expo push API returned ${response.status}`);
      }
    } catch (err) {
      this.logger.warn(`Expo push delivery failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly repository: NotificationRepository,
    private readonly expoPush: ExpoPushService,
  ) {}

  list(orgId: string, membershipId: string) {
    return this.repository.listForMember(orgId, membershipId);
  }

  markAsRead(orgId: string, membershipId: string, notificationId: string) {
    return this.repository.markAsRead(orgId, membershipId, notificationId);
  }

  markAllAsRead(orgId: string, membershipId: string) {
    return this.repository.markAllAsRead(orgId, membershipId);
  }

  getPreferences(orgId: string, membershipId: string) {
    return this.repository.getPreferences(orgId, membershipId);
  }

  updatePreferences(orgId: string, membershipId: string, prefs: NotificationPreferenceRecord) {
    return this.repository.updatePreferences(orgId, membershipId, prefs);
  }

  registerDevice(orgId: string, membershipId: string, expoPushToken: string) {
    return this.repository.registerDevice(orgId, membershipId, expoPushToken);
  }

  unregisterDevice(orgId: string, membershipId: string, expoPushToken?: string) {
    return this.repository.unregisterDevice(orgId, membershipId, expoPushToken);
  }

  async deliver(
    orgId: string,
    membershipId: string,
    category: NotificationCategory,
    title: string,
    body: string,
  ): Promise<void> {
    const prefs = await this.repository.getPreferences(orgId, membershipId);
    if (!this.isCategoryEnabled(prefs, category)) return;

    await this.repository.create(orgId, { membershipId, category, title, body });
    const tokens = await this.repository.listDeviceTokens(orgId, membershipId);
    await this.expoPush.send(tokens, title, body);
  }

  async deliverToAllMembers(
    orgId: string,
    category: NotificationCategory,
    title: string,
    body: string,
  ): Promise<void> {
    const membershipIds = await this.repository.listActiveMemberIds(orgId);
    await Promise.all(membershipIds.map((membershipId) => this.deliver(orgId, membershipId, category, title, body)));
  }

  private isCategoryEnabled(prefs: NotificationPreferenceRecord, category: NotificationCategory): boolean {
    switch (category) {
      case 'payment_confirmation':
        return prefs.paymentConfirmations;
      case 'contribution_reminder':
        return prefs.contributionReminders;
      case 'meeting_reminder':
        return prefs.meetingReminders;
      case 'announcement':
        return prefs.announcements;
      default:
        return true;
    }
  }
}
