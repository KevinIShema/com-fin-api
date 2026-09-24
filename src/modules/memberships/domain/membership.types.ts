export type MembershipStatus = 'active' | 'suspended' | 'left';
export type OrganisationRoleKey = 'org_admin' | 'treasurer' | 'secretary' | 'member';

/**
 * The database split: org_admin/treasurer/secretary live in `OrganisationStaff`
 * (com-fin-admin-facing, one org per account), 'member' lives in `Membership`
 * (com-fin-member-app-facing, multi-org). Every register/invite/status-change
 * operation routes on this.
 */
export const STAFF_ROLE_KEYS: readonly OrganisationRoleKey[] = ['org_admin', 'treasurer', 'secretary'];

export function isStaffRoleKey(roleKey: string): boolean {
  return (STAFF_ROLE_KEYS as readonly string[]).includes(roleKey);
}

export interface MembershipSummaryRecord {
  id: string;
  orgId: string;
  userId: string;
  roleId: string;
  roleKey: string;
  status: MembershipStatus;
  joinedAt: Date;
  leftAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  fullName: string;
  email: string | null;
  phone: string | null;
  memberCode?: string;
  userStatus?: string;
  accountNumber?: string | null;
  orgName: string;
  groupId: string | null;
  groupName: string | null;
}

export interface AttendanceRecord {
  id: string;
  meetingId: string;
  status: string;
  recordedAt: Date;
}

export interface ReceiptRecord {
  id: string;
  receiptType: string;
  receiptNumber: string;
  issuedAt: Date;
  storageRef: string | null;
}

export interface MemberProfileRecord {
  membership: MembershipSummaryRecord;
  savingsAccountId: string | null;
  savingsAccountNumber?: string | null;
  loanAccountId?: string | null;
  loanAccountNumber?: string | null;
  balance: string | null;
  loanBalance?: string | null;
  recentAttendance: AttendanceRecord[];
  documents: ReceiptRecord[];
}
