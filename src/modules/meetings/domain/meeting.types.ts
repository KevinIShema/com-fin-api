export type MeetingStatus = 'scheduled' | 'completed' | 'cancelled';
export type AttendanceStatus = 'present' | 'absent' | 'excused';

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

/** Includes memberFullName (joined from User) — the OpenAPI-declared Attendance shape, not just the raw attendance row. */
export interface AttendanceRecord {
  id: string;
  orgId: string;
  meetingId: string;
  membershipId: string;
  memberFullName: string;
  status: AttendanceStatus;
  recordedAt: Date;
}
