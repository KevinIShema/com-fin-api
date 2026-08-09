import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { NotificationsService } from './notifications.service';

export interface PaymentClaimConfirmedEvent {
  orgId: string;
  membershipId: string;
  amount: bigint;
}

export interface RotationQueueAdvancedEvent {
  orgId: string;
  entryId: string;
  transactionId: string;
}

export interface MeetingScheduledEvent {
  orgId: string;
  meetingId: string;
  scheduledAt: Date;
  location: string | null;
}

@Injectable()
export class NotificationEventsListener {
  private readonly logger = new Logger(NotificationEventsListener.name);

  constructor(
    private readonly notificationsService: NotificationsService,
    private readonly tenantContext: TenantContextService,
  ) {}

  @OnEvent(EVENT_NAMES.PAYMENT_CLAIM_CONFIRMED)
  async onPaymentClaimConfirmed(event: PaymentClaimConfirmedEvent): Promise<void> {
    const amount = bigintToSafeNumber(event.amount);
    await this.notificationsService.deliver(
      event.orgId,
      event.membershipId,
      'payment_confirmation',
      'Contribution confirmed',
      `Your ${amount.toLocaleString()} RWF contribution was verified.`,
    );
  }

  @OnEvent(EVENT_NAMES.ROTATION_QUEUE_ADVANCED)
  async onRotationAdvanced(event: RotationQueueAdvancedEvent): Promise<void> {
    const entry = await this.tenantContext.withOrgScope(event.orgId, async (tx) =>
      tx.rotationQueue.findFirst({ where: { id: event.entryId, orgId: event.orgId } }),
    );
    if (!entry) return;

    await this.notificationsService.deliver(
      event.orgId,
      entry.membershipId,
      'payment_confirmation',
      'Rotation payout processed',
      'Your rotation payout has been posted to the ledger.',
    );
  }

  @OnEvent(EVENT_NAMES.MEETING_SCHEDULED)
  async onMeetingScheduled(event: MeetingScheduledEvent): Promise<void> {
    const when = event.scheduledAt.toISOString().slice(0, 16).replace('T', ' ');
    const location = event.location ? ` at ${event.location}` : '';
    await this.notificationsService.deliverToAllMembers(
      event.orgId,
      'meeting_reminder',
      'Upcoming meeting scheduled',
      `A meeting is scheduled for ${when}${location}.`,
    );
  }
}
