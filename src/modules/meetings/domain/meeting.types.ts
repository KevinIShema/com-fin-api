export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'excused';

export interface MeetingRecord {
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

export interface AttendanceRecord {
  id: string;
  orgId: string;
  meetingId: string;
  membershipId: string;
  memberFullName: string;
  status: AttendanceStatus;
  recordedAt: Date;
}
