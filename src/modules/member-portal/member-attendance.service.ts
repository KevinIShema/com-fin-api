import { Injectable } from '@nestjs/common';
import { MeetingRepository } from '../meetings/repositories/meeting.repository';

export interface MemberAttendanceSummaryView {
  attendedCount: number;
  totalMeetings: number;
  percentage: number;
}

@Injectable()
export class MemberAttendanceService {
  constructor(private readonly meetingRepository: MeetingRepository) {}

  async getSummary(orgId: string, membershipId: string): Promise<MemberAttendanceSummaryView> {
    const records = await this.meetingRepository.listMemberAttendanceSummary(orgId, membershipId);
    const totalMeetings = records.length;
    const attendedCount = records.filter((r) => r.status === 'present').length;
    return {
      attendedCount,
      totalMeetings,
      percentage: totalMeetings === 0 ? 0 : Math.round((attendedCount / totalMeetings) * 100),
    };
  }
}
