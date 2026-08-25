export type OrganisationStatus = 'pending' | 'active' | 'suspended' | 'archived';

export interface OrganisationRecord {
  id: string;
  name: string;
  groupType: string;
  district: string;
  currency: string;
  defaultLanguage: string;
  status: OrganisationStatus;
  termsAndConditions: string | null;
  maxMembers: number | null;
  maxMonthlyVolume: number | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganisationListItemRecord extends OrganisationRecord {
  memberCount: number;
}

export interface OrganisationModuleRecord {
  id: string;
  orgId: string;
  moduleKey: string;
  enabled: boolean;
  config: Record<string, unknown> | null;
  enabledAt: Date | null;
  enabledBy: string | null;
  createdAt: Date;
  updatedAt: Date;
}

/** Valid status transitions — the single source of truth for the lifecycle state machine. */
export const ORGANISATION_TRANSITIONS: Record<OrganisationStatus, OrganisationStatus[]> = {
  pending: ['active', 'archived'],
  active: ['suspended', 'archived'],
  suspended: ['active', 'archived'],
  archived: ['active'],
};
