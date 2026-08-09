import type { MongoAbility } from '@casl/ability';

export type Action = 'create' | 'read' | 'update' | 'delete' | 'manage';

export type Subject =
  | 'Organisation'
  | 'OrganisationModule'
  | 'Membership'
  | 'MembershipInvite'
  | 'Account'
  | 'Transaction'
  | 'LedgerEntry'
  | 'ContributionSchedule'
  | 'RotationQueue'
  | 'Meeting'
  | 'MeetingRsvp'
  | 'Attendance'
  | 'Notification'
  | 'NotificationDevice'
  | 'NotificationPreference'
  | 'Receipt'
  | 'PaymentClaim'
  | 'LoanApplication'
  | 'AuditLog'
  | 'all';

export type AppAbility = MongoAbility<[Action, Subject]>;
