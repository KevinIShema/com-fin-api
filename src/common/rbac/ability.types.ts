import type { MongoAbility } from '@casl/ability';

// 'reverse' is deliberately its own action, not folded into 'update' —
// Transaction/LedgerEntry are hard-denied 'update'/'delete' for every role
// (see CaslAbilityFactory's append-only rule), so reversal needs a distinct
// grant that bypasses that blanket denial without weakening it.
export type Action = 'create' | 'read' | 'update' | 'delete' | 'manage' | 'reverse';

export type Subject =
  | 'Organisation'
  | 'OrganisationModule'
  | 'Membership'
  | 'MembershipInvite'
  | 'Account'
  | 'Transaction'
  | 'LedgerEntry'
  | 'ContributionSchedule'
  | 'Group'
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
  | 'LoanRepayment'
  | 'MemberObligation'
  | 'MemberMessage'
  | 'Notification'
  | 'AuditLog'
  | 'Enquiry'
  | 'all';

export type AppAbility = MongoAbility<[Action, Subject]>;
