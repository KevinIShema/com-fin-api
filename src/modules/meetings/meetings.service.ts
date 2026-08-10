import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import { MeetingFinalizedError, MeetingNotFoundError } from './domain/meeting.errors';
import type { AttendanceRecord, AttendanceStatus, MeetingRecord, MeetingStatus } from './domain/meeting.types';
import { MeetingRepository } from './repositories/meeting.repository';

export interface MeetingView {
  id: string;
  orgId: string;
  scheduledAt: Date;
  location: string | null;
  agenda: string | null;
  minutes: string | null;
  status: MeetingStatus;
  finalizedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AttendanceView {
  id: string;
  orgId: string;
  meetingId: string;
  membershipId: string;
  memberFullName: string;
  status: AttendanceStatus;
  recordedAt: Date;
}

@Injectable()
export class MeetingsService {
  constructor(
    private readonly repository: MeetingRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async list(orgId: string, filter: { page: number; pageSize: number }): Promise<{ items: MeetingView[]; total: number }> {
    const { items, total } = await this.repository.list(orgId, filter);
    return { items: items.map(this.toMeetingView), total };
  }

  async get(orgId: string, meetingId: string): Promise<MeetingView> {
    const record = await this.requireMeeting(orgId, meetingId);
    return this.toMeetingView(record);
  }

  async create(orgId: string, input: { scheduledAt: string; location?: string; agenda?: string }): Promise<MeetingView> {
    const record = await this.repository.create(orgId, {
      scheduledAt: new Date(input.scheduledAt),
      location: input.location,
      agenda: input.agenda,
    });
    this.eventEmitter.emit(EVENT_NAMES.MEETING_SCHEDULED, {
      orgId,
      meetingId: record.id,
      scheduledAt: record.scheduledAt,
      location: record.location,
    });
    return this.toMeetingView(record);
  }

  async update(
    orgId: string,
    meetingId: string,
    input: {
      scheduledAt?: string;
      location?: string;
      agenda?: string;
      minutes?: string;
      status?: MeetingStatus;
    },
  ): Promise<MeetingView> {
    const existing = await this.requireMeeting(orgId, meetingId);
    if (existing.finalizedAt) {
      throw new MeetingFinalizedError();
    }
    const record = await this.repository.update(orgId, meetingId, {
      ...(input.scheduledAt !== undefined ? { scheduledAt: new Date(input.scheduledAt) } : {}),
      ...(input.location !== undefined ? { location: input.location } : {}),
      ...(input.agenda !== undefined ? { agenda: input.agenda } : {}),
      ...(input.minutes !== undefined ? { minutes: input.minutes } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
    });
    if (input.status === 'completed' && existing.status !== 'completed') {
      this.eventEmitter.emit(EVENT_NAMES.MEETING_FINALIZED, { orgId, meetingId });
    }
    return this.toMeetingView(record);
  }

  async listAttendance(orgId: string, meetingId: string): Promise<AttendanceView[]> {
    await this.requireMeeting(orgId, meetingId);
    const records = await this.repository.listAttendance(orgId, meetingId);
    return records.map(this.toAttendanceView);
  }

  async recordAttendance(
    orgId: string,
    meetingId: string,
    records: { membershipId: string; status: AttendanceStatus }[],
  ): Promise<AttendanceView[]> {
    const meeting = await this.requireMeeting(orgId, meetingId);
    if (meeting.finalizedAt) {
      throw new MeetingFinalizedError();
    }
    const saved = await this.repository.upsertAttendance(orgId, meetingId, records);
    return saved.map(this.toAttendanceView);
  }

  private async requireMeeting(orgId: string, meetingId: string): Promise<MeetingRecord> {
    const record = await this.repository.findById(orgId, meetingId);
    if (!record) {
      throw new MeetingNotFoundError();
    }
    return record;
  }

  private toMeetingView = (record: MeetingRecord): MeetingView => ({ ...record });

  private toAttendanceView = (record: AttendanceRecord): AttendanceView => ({ ...record });
}
