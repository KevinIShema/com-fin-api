import { mock, MockProxy } from 'jest-mock-extended';
import { NotificationsService, ExpoPushService } from './notifications.service';
import { NotificationRepository } from './repositories/notification.repository';

describe('NotificationsService', () => {
  let repository: MockProxy<NotificationRepository>;
  let expoPush: MockProxy<ExpoPushService>;
  let service: NotificationsService;

  beforeEach(() => {
    repository = mock<NotificationRepository>();
    expoPush = mock<ExpoPushService>();
    service = new NotificationsService(repository, expoPush);
  });

  it('skips delivery when payment confirmations are disabled', async () => {
    repository.getPreferences.mockResolvedValue({
      paymentConfirmations: false,
      contributionReminders: true,
      meetingReminders: true,
      announcements: true,
    });

    await service.deliver('org-1', 'member-1', 'payment_confirmation', 'Title', 'Body');

    expect(repository.create).not.toHaveBeenCalled();
    expect(expoPush.send).not.toHaveBeenCalled();
  });

  it('creates an in-app notification and sends push when enabled', async () => {
    repository.getPreferences.mockResolvedValue({
      paymentConfirmations: true,
      contributionReminders: true,
      meetingReminders: true,
      announcements: true,
    });
    repository.listDeviceTokens.mockResolvedValue(['ExponentPushToken[abc]']);

    await service.deliver('org-1', 'member-1', 'payment_confirmation', 'Title', 'Body');

    expect(repository.create).toHaveBeenCalledWith('org-1', {
      membershipId: 'member-1',
      category: 'payment_confirmation',
      title: 'Title',
      body: 'Body',
    });
    expect(expoPush.send).toHaveBeenCalledWith(['ExponentPushToken[abc]'], 'Title', 'Body');
  });
});
