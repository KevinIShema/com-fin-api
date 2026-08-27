import { mock, MockProxy } from 'jest-mock-extended';
import { NotificationEventsListener } from './notification-events.listener';
import { NotificationsService } from './notifications.service';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';

describe('NotificationEventsListener', () => {
  let notificationsService: MockProxy<NotificationsService>;
  let tenantContext: MockProxy<TenantContextService>;
  let listener: NotificationEventsListener;

  beforeEach(() => {
    notificationsService = mock<NotificationsService>();
    tenantContext = mock<TenantContextService>();
    listener = new NotificationEventsListener(notificationsService, tenantContext);
  });

  it('delivers an organisation member notice as an announcement to all members', async () => {
    await listener.onOrganisationMemberNotice({
      orgId: 'org-1',
      title: 'Terms & conditions updated',
      body: "Your organisation's admins updated the terms & conditions.",
    });

    expect(notificationsService.deliverToAllMembers).toHaveBeenCalledWith(
      'org-1',
      'announcement',
      'Terms & conditions updated',
      "Your organisation's admins updated the terms & conditions.",
    );
  });
});
