import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import { ObligationsService } from './obligations.service';

export interface MeetingFinalizedEvent {
  orgId: string;
  meetingId: string;
}

@Injectable()
export class ObligationsListener {
  constructor(private readonly obligationsService: ObligationsService) {}

  @OnEvent(EVENT_NAMES.MEETING_FINALIZED)
  async onMeetingFinalized(event: MeetingFinalizedEvent): Promise<void> {
    await this.obligationsService.assessMeetingFines(event.orgId, event.meetingId);
  }
}
