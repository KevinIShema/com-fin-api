/**
 * Central registry of domain event names emitted via EventEmitter2. Modules talk to
 * each other through these events wherever there isn't a hard synchronous
 * dependency — keep payload shapes next to each constant's usage, not here.
 */
export const EVENT_NAMES = {
  LEDGER_TRANSACTION_POSTED: 'ledger.transaction.posted',
  CONTRIBUTION_RECORDED: 'contribution.recorded',
  MEMBER_REGISTERED: 'member.registered',
  MEMBERSHIP_ROLE_CHANGED: 'membership.role_change',
  MEMBER_LEFT: 'member.left',
  MEMBERSHIP_INVITE_ACCEPTED: 'membership_invite.accepted',
  ROTATION_QUEUE_ADVANCED: 'rotation_queue.advanced',
  ROTATION_QUEUE_PAUSED: 'rotation_queue.paused',
  ROTATION_QUEUE_SKIPPED: 'rotation_queue.skipped',
  ROTATION_QUEUE_REPLACED: 'rotation_queue.replaced',
  MEETING_FINALIZED: 'meeting.finalized',
  MEETING_SCHEDULED: 'meeting.scheduled',
  PAYMENT_CLAIM_SUBMITTED: 'payment_claim.submitted',
  PAYMENT_CLAIM_CONFIRMED: 'payment_claim.confirmed',
  PAYMENT_CLAIM_REJECTED: 'payment_claim.rejected',
  ORGANISATION_MODULE_ENABLED: 'organisation_module.enabled',
  /** Admin opted in to notify members about an organisation-level change (terms, policy, settings). */
  ORGANISATION_MEMBER_NOTICE: 'organisation.member_notice',
  /** A loan application reached a terminal-ish outcome the borrower should hear about. */
  LOAN_APPLICATION_OUTCOME: 'loan_application.outcome',
} as const;

export type EventName = (typeof EVENT_NAMES)[keyof typeof EVENT_NAMES];
