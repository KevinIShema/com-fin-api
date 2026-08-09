import { Injectable } from '@nestjs/common';
import { NotificationRepository } from './repositories/notification.repository';
import { NotificationPreferenceRepository, type UpdateNotificationPreferenceInput } from './repositories/notification-preference.repository';
import { NotificationDeviceRepository } from './repositories/notification-device.repository';
import { NotificationNotFoundError } from './domain/notification.errors';
import type { NotificationPreferenceRecord, NotificationRecord } from './domain/notification.types';

@Injectable()
export class NotificationsService {
  constructor(
    private readonly notificationRepository: NotificationRepository,
    private readonly preferenceRepository: NotificationPreferenceRepository,
    private readonly deviceRepository: NotificationDeviceRepository,
  ) {}

  list(orgId: string, membershipId: string): Promise<NotificationRecord[]> {
    return this.notificationRepository.listForMembership(orgId, membershipId);
  }

  async markRead(orgId: string, membershipId: string, id: string): Promise<NotificationRecord> {
    const record = await this.notificationRepository.findById(orgId, id);
    if (!record || record.membershipId !== membershipId) {
      throw new NotificationNotFoundError();
    }
    return this.notificationRepository.markRead(id);
  }

  getPreferences(orgId: string, membershipId: string): Promise<NotificationPreferenceRecord> {
    return this.preferenceRepository.ensure(orgId, membershipId);
  }

  updatePreferences(orgId: string, membershipId: string, input: UpdateNotificationPreferenceInput): Promise<NotificationPreferenceRecord> {
    return this.preferenceRepository.update(orgId, membershipId, input);
  }

  registerDevice(orgId: string, membershipId: string, expoPushToken: string): Promise<void> {
    return this.deviceRepository.register(orgId, membershipId, expoPushToken);
  }

  unregisterDevice(orgId: string, membershipId: string): Promise<void> {
    return this.deviceRepository.unregisterAllForMembership(orgId, membershipId);
  }
}
