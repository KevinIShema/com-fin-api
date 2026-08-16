import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { ObligationsService } from './obligations.service';

export interface MeetingFinalizedEvent {
  orgId: string;
  meetingId: string;
}

/** Not a real user — see loan-overdue-enforcement.cron.ts's SYSTEM_ACTOR_ID doc comment; same reasoning applies here. */
const SYSTEM_ACTOR_ID = '00000000-0000-0000-0000-000000000000';

@Injectable()
export class ObligationsListener {
  private readonly logger = new Logger(ObligationsListener.name);

  constructor(
    private readonly obligationsService: ObligationsService,
    private readonly tenantContext: TenantContextService,
  ) {}

  /**
   * EventEmitter2's `.emit()` (used by MeetingsService.update, deliberately —
   * finalizing a meeting shouldn't block on fine assessment) doesn't await its
   * listeners, so this runs *after* the HTTP request that finalized the
   * meeting has already responded and its transaction has committed. Reusing
   * that request's ambient AsyncLocalStorage-scoped Prisma client here would
   * fail ("Transaction already closed") — this must open its own transaction,
   * exactly like NotificationRepository does for the same reason.
   */
  @OnEvent(EVENT_NAMES.MEETING_FINALIZED)
  async onMeetingFinalized(event: MeetingFinalizedEvent): Promise<void> {
    try {
      await this.tenantContext.withOrgScope(event.orgId, (tx) =>
        this.tenantContext.run(
          {
            orgId: event.orgId,
            userId: SYSTEM_ACTOR_ID,
            membershipId: SYSTEM_ACTOR_ID,
            roleKey: 'system',
            tx,
            requestId: `event:meeting.finalized:${randomUUID()}`,
          },
          () => this.obligationsService.assessMeetingFines(event.orgId, event.meetingId),
        ),
      );
    } catch (err) {
      this.logger.error(
        `Meeting fine assessment failed for meeting ${event.meetingId}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }
}
