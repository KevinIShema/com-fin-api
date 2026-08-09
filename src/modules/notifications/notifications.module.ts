import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationRepository } from './repositories/notification.repository';
import { NotificationPreferenceRepository } from './repositories/notification-preference.repository';
import { NotificationDeviceRepository } from './repositories/notification-device.repository';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, NotificationRepository, NotificationPreferenceRepository, NotificationDeviceRepository],
})
export class NotificationsModule {}
