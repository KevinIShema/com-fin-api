import { Injectable } from '@nestjs/common';
import { MeetingRepository, type ListMeetingsFilter } from './repositories/meeting.repository';
import { AttendanceRepository, type AttendanceRecordInput } from './repositories/attendance.repository';
import { MeetingNotFoundError } from './domain/meeting.errors';
import type { AttendanceRecord, MeetingRecord } from './domain/meeting.types';

export interface CreateMeetingServiceInput {
  scheduledAt: string;
  location?: string;
  agenda?: string;
}

export interface UpdateMeetingServiceInput {
  scheduledAt?: string;
  location?: string;
  agenda?: string;
  minutes?: string;
  status?: string;
}

@Injectable()
export class MeetingsService {
  constructor(
    private readonly meetingRepository: MeetingRepository,
    private readonly attendanceRepository: AttendanceRepository,
  ) {}

  list(orgId: string, filter: ListMeetingsFilter): Promise<{ items: MeetingRecord[]; total: number }> {
    return this.meetingRepository.list(orgId, filter);
  }

  async get(orgId: string, id: string): Promise<MeetingRecord> {
    const record = await this.meetingRepository.findById(orgId, id);
    if (!record) throw new MeetingNotFoundError();
    return record;
  }

  create(orgId: string, input: CreateMeetingServiceInput): Promise<MeetingRecord> {
    return this.meetingRepository.create(orgId, {
      scheduledAt: new Date(input.scheduledAt),
      location: input.location,
      agenda: input.agenda,
    });
  }

  async update(orgId: string, id: string, input: UpdateMeetingServiceInput): Promise<MeetingRecord> {
    await this.get(orgId, id); // 404s before attempting the update if the meeting doesn't belong to this org
    return this.meetingRepository.update(id, {
      scheduledAt: input.scheduledAt ? new Date(input.scheduledAt) : undefined,
      location: input.location,
      agenda: input.agenda,
      minutes: input.minutes,
      status: input.status,
    });
  }

  async listAttendance(orgId: string, meetingId: string): Promise<AttendanceRecord[]> {
    await this.get(orgId, meetingId);
    return this.attendanceRepository.listForMeeting(orgId, meetingId);
  }

  async recordAttendance(orgId: string, meetingId: string, records: AttendanceRecordInput[]): Promise<AttendanceRecord[]> {
    await this.get(orgId, meetingId);
    return this.attendanceRepository.recordBulk(orgId, meetingId, records);
  }
}
