import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationEventsListener } from './notification-events.listener';
import { NotificationsService, ExpoPushService } from './notifications.service';
import { NotificationRepository } from './repositories/notification.repository';

@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService, ExpoPushService, NotificationRepository, NotificationEventsListener],
  exports: [NotificationsService],
})
export class NotificationsModule {}
