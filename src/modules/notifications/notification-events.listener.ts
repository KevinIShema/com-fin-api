import { Injectable } from '@nestjs/common';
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

export interface OrganisationMemberNoticeEvent {
  orgId: string;
  title: string;
  body: string;
}

export interface LoanApplicationOutcomeEvent {
  orgId: string;
  membershipId: string;
  outcome: 'approved' | 'rejected' | 'disbursed' | 'expired';
  /** Whole currency units — present for 'disbursed'. */
  amount?: number;
  reason?: string | null;
}

@Injectable()
export class NotificationEventsListener {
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

  /**
   * Fired only when an admin ticks "notify members" while saving an
   * organisation-level change (terms, loan/meeting policy, settings). Rides
   * the existing 'announcement' category so it honours the member's
   * announcements preference and needs no new preference column.
   */
  @OnEvent(EVENT_NAMES.ORGANISATION_MEMBER_NOTICE)
  async onOrganisationMemberNotice(event: OrganisationMemberNoticeEvent): Promise<void> {
    await this.notificationsService.deliverToAllMembers(event.orgId, 'announcement', event.title, event.body);
  }

  @OnEvent(EVENT_NAMES.LOAN_APPLICATION_OUTCOME)
  async onLoanApplicationOutcome(event: LoanApplicationOutcomeEvent): Promise<void> {
    const [category, title, body] = ((): ['payment_confirmation' | 'announcement', string, string] => {
      switch (event.outcome) {
        case 'disbursed':
          return [
            'payment_confirmation',
            'Loan disbursed',
            `Your loan of ${(event.amount ?? 0).toLocaleString()} RWF has been disbursed.`,
          ];
        case 'approved':
          return ['announcement', 'Loan approved', 'Your loan application was approved and is awaiting disbursement.'];
        case 'rejected':
          return [
            'announcement',
            'Loan application declined',
            event.reason?.trim() ? `Your loan application was declined: ${event.reason}` : 'Your loan application was declined.',
          ];
        case 'expired':
          return [
            'announcement',
            'Loan application expired',
            'Your loan application expired without a decision. You can submit a new one.',
          ];
      }
    })();
    await this.notificationsService.deliver(event.orgId, event.membershipId, category, title, body);
  }
}
