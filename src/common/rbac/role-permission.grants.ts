/**
 * Authoritative organisation role catalogue and role_permission grants.
 * Seed (`prisma:seed`) and RolePermissionSyncService both upsert from here so
 * a newly boarded org is not stuck with whatever grants happened to exist the
 * last time someone ran seed — enquiry / member_message in particular landed
 * after many environments were first seeded.
 */

export const ORG_ROLES = [
  { key: 'org_admin', name: 'Organisation Admin' },
  { key: 'treasurer', name: 'Treasurer' },
  { key: 'secretary', name: 'Secretary' },
  { key: 'member', name: 'Member' },
] as const;

export type OrgRoleKey = (typeof ORG_ROLES)[number]['key'];

export const STAFF_ORG_ROLE_KEYS = ['org_admin', 'treasurer', 'secretary'] as const satisfies readonly OrgRoleKey[];

const ALL_SUBJECT_ACTIONS: Record<string, string[]> = {
  organisation: ['read', 'update'],
  organisation_module: ['read', 'update'],
  membership: ['create', 'read', 'update', 'delete'],
  membership_invite: ['create', 'read', 'update', 'delete'],
  account: ['read'],
  transaction: ['create', 'read'],
  ledger_entry: ['read'],
  contribution_schedule: ['create', 'read', 'update', 'delete'],
  group: ['create', 'read', 'update', 'delete'],
  rotation_queue: ['create', 'read', 'update'],
  meeting: ['create', 'read', 'update', 'delete'],
  meeting_rsvp: ['create', 'read', 'update'],
  notification: ['create', 'read', 'update'],
  notification_device: ['create', 'delete'],
  notification_preference: ['read', 'update'],
  attendance: ['create', 'read', 'update'],
  receipt: ['create', 'read'],
  payment_claim: ['create', 'read', 'update'],
  loan_application: ['create', 'read', 'update', 'vote'],
  loan_repayment: ['create', 'read', 'update'],
  member_obligation: ['create', 'read', 'update'],
  member_message: ['create', 'read', 'update'],
  audit_log: ['read'],
  enquiry: ['create', 'read'],
};

export const ROLE_PERMISSION_GRANTS: Record<OrgRoleKey, string[]> = {
  // org_admin gets the full Phase 1 permission catalogue — the org's
  // superuser — plus transaction:read/reverse explicitly: `transaction` was
  // never a key in ALL_SUBJECT_ACTIONS (it's handled structurally in
  // CaslAbilityFactory, not via the generic per-subject grant loop), so the
  // org superuser needs these listed by hand, same as treasurer already does.
  org_admin: [
    ...Object.entries(ALL_SUBJECT_ACTIONS).flatMap(([subject, actions]) =>
      actions.map((action) => `${subject}:${action}`),
    ),
    'transaction:read',
    'transaction:reverse',
  ],
  treasurer: [
    'organisation:read',
    'organisation_module:read',
    'membership:create',
    'membership:read',
    'membership_invite:create',
    'membership_invite:read',
    'account:read',
    'transaction:create',
    'transaction:read',
    'transaction:reverse',
    'ledger_entry:read',
    'contribution_schedule:create',
    'contribution_schedule:read',
    'contribution_schedule:update',
    'group:create',
    'group:read',
    'group:update',
    'rotation_queue:create',
    'rotation_queue:read',
    'rotation_queue:update',
    'meeting:read',
    'attendance:read',
    'receipt:create',
    'receipt:read',
    'payment_claim:create',
    'payment_claim:read',
    'payment_claim:update',
    'loan_application:read',
    'loan_application:update',
    'loan_application:vote',
    'loan_repayment:read',
    'loan_repayment:update',
    'member_obligation:read',
    'member_obligation:update',
    'member_message:read',
    'member_message:update',
    'notification:read',
    'notification:update',
    'audit_log:read',
    'enquiry:create',
    'enquiry:read',
  ],
  secretary: [
    'organisation:read',
    'membership:create',
    'membership:read',
    'membership_invite:create',
    'membership_invite:read',
    'meeting:create',
    'meeting:read',
    'meeting:update',
    'attendance:create',
    'attendance:read',
    'attendance:update',
    'contribution_schedule:read',
    'group:read',
    'rotation_queue:read',
    'receipt:read',
    'loan_application:read',
    'loan_application:vote',
    'member_message:read',
    'member_message:update',
    'notification:read',
    'notification:update',
    'enquiry:create',
    'enquiry:read',
  ],
  member: [
    'organisation:read',
    'membership:read',
    'account:read',
    'transaction:read',
    'ledger_entry:read',
    'contribution_schedule:read',
    'group:read',
    'rotation_queue:read',
    'meeting:read',
    'meeting_rsvp:update',
    'notification:read',
    'notification_preference:read',
    'notification_preference:update',
    'notification_device:create',
    'notification_device:delete',
    'attendance:read',
    'receipt:read',
    'notification:read',
    'notification:update',
    'payment_claim:create',
    'payment_claim:read',
    'loan_application:create',
    'loan_application:read',
    'loan_repayment:create',
    'loan_repayment:read',
    'member_obligation:read',
    'member_obligation:update',
    'member_message:create',
    'member_message:read',
  ],
};

export function allPermissionKeys(): string[] {
  return [...new Set(Object.values(ROLE_PERMISSION_GRANTS).flat())];
}

export function isStaffOrgRoleKey(roleKey: string): boolean {
  return (STAFF_ORG_ROLE_KEYS as readonly string[]).includes(roleKey);
}
