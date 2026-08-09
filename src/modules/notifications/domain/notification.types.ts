export type NotificationCategory = 'payment_confirmation' | 'contribution_reminder' | 'meeting_reminder' | 'announcement';

export interface NotificationRecord {
  id: string;
  orgId: string;
  membershipId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  createdAt: Date;
  readAt: Date | null;
}

export interface NotificationPreferenceRecord {
  id: string;
  orgId: string;
  membershipId: string;
  paymentConfirmations: boolean;
  contributionReminders: boolean;
  meetingReminders: boolean;
  announcements: boolean;
}

export interface NotificationDeviceRecord {
  id: string;
  orgId: string;
  membershipId: string;
  expoPushToken: string;
  registeredAt: Date;
  lastSeenAt: Date;
}
