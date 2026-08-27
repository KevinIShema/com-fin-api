export interface UserRecord {
  id: string;
  memberCode: string;
  email: string | null;
  phone: string | null;
  passwordHash: string;
  fullName: string;
  preferredLanguage: 'en' | 'rw';
  status: 'active' | 'suspended' | 'deactivated';
  createdAt: Date;
  updatedAt: Date;
}

export interface ActiveMembershipRecord {
  membershipId: string;
  orgId: string;
  orgName: string;
  roleKey: string;
}

export interface ActiveStaffRecord {
  staffId: string;
  orgId: string;
  orgName: string;
  roleKey: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
