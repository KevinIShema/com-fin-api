import { Injectable } from '@nestjs/common';
import { MeetingNotFoundError } from '../meetings/domain/meeting.errors';
import { MeetingRepository } from '../meetings/repositories/meeting.repository';

export type RsvpStatus = 'yes' | 'no' | 'maybe' | 'no_response';

export interface MemberMeetingView {
  id: string;
  orgId: string;
  scheduledAt: Date;
  location: string | null;
  agenda: string | null;
  minutes: string | null;
  status: string;
  finalizedAt: Date | null;
  rsvpStatus: RsvpStatus;
  attendanceStatus: string | null;
}

@Injectable()
export class MemberMeetingsService {
  constructor(private readonly meetingRepository: MeetingRepository) {}

  async listForMember(
    orgId: string,
    membershipId: string,
    filter: { page: number; pageSize: number },
  ): Promise<MemberMeetingView[]> {
    const { items } = await this.meetingRepository.list(orgId, filter);
    const meetingIds = items.map((m) => m.id);
    const [rsvps, attendances] = await Promise.all([
      this.meetingRepository.findRsvpsForMember(orgId, membershipId, meetingIds),
      this.meetingRepository.findAttendanceForMember(orgId, membershipId, meetingIds),
    ]);
    const rsvpByMeeting = new Map(rsvps.map((r) => [r.meetingId, r.status as RsvpStatus]));
    const attendanceByMeeting = new Map(attendances.map((a) => [a.meetingId, a.status]));

    return items.map((meeting) => ({
      id: meeting.id,
      orgId: meeting.orgId,
      scheduledAt: meeting.scheduledAt,
      location: meeting.location,
      agenda: meeting.agenda,
      minutes: meeting.minutes,
      status: meeting.status,
      finalizedAt: meeting.finalizedAt,
      rsvpStatus: rsvpByMeeting.get(meeting.id) ?? 'no_response',
      attendanceStatus: attendanceByMeeting.get(meeting.id) ?? null,
    }));
  }

  async rsvp(orgId: string, membershipId: string, meetingId: string, status: RsvpStatus): Promise<MemberMeetingView> {
    const meeting = await this.meetingRepository.findById(orgId, meetingId);
    if (!meeting) {
      throw new MeetingNotFoundError();
    }
    await this.meetingRepository.upsertRsvp(orgId, meetingId, membershipId, status);
    const match = (await this.listForMember(orgId, membershipId, { page: 1, pageSize: 100 })).find((m) => m.id === meetingId);
    if (!match) {
      throw new MeetingNotFoundError();
    }
    return match;
  }
}
