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

/**
 * Baseline modules created (enabled) for every new organisation. Keep in sync
 * with seed.ts's SEED_ORG_MODULE_KEYS — seeded orgs and registered orgs must
 * start with the same catalogue or the admin portal gates members/savings as
 * "not enabled" for one and not the other.
 */
export const DEFAULT_ORG_MODULE_KEYS = ['members', 'savings', 'meetings', 'rotation_queue', 'loans'] as const;

/** Valid status transitions — the single source of truth for the lifecycle state machine. */
export const ORGANISATION_TRANSITIONS: Record<OrganisationStatus, OrganisationStatus[]> = {
  pending: ['active', 'archived'],
  active: ['suspended', 'archived'],
  suspended: ['active', 'archived'],
  archived: ['active'],
};
