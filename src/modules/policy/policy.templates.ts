import type { LoansModulePolicy, MeetingsModulePolicy } from './domain/policy.types';

export const DEFAULT_MEETINGS_POLICY: MeetingsModulePolicy = {
  fines: {
    enabled: true,
    mode: 'assess_auto_collect_manual',
    autoAssessOnFinalize: true,
    excusedExempt: true,
    rules: [
      { trigger: 'absent', amount: 2000 },
      { trigger: 'late', amount: 500, graceMinutes: 15 },
    ],
  },
};

export const DEFAULT_LOANS_POLICY: LoansModulePolicy = {
  profitModel: 'flat_total',
  defaultInterestRate: 0.05,
  defaultTermMonths: 12,
  approval: { mode: 'single', threshold: 2, allowOverdraft: false, expiresAfterDays: 14 },
  schedule: { frequency: 'monthly', graceDays: 7 },
  enforcement: {
    collectionMode: 'assess_auto_collect_manual',
    overdueActions: [
      { afterDays: 7, action: 'notify_member' },
      { afterDays: 14, action: 'assess_late_fee', amount: 1000 },
      { afterDays: 30, action: 'block_new_loan' },
    ],
  },
  eligibility: {
    rules: [
      { type: 'min_membership_duration', minDays: 90 },
      { type: 'min_savings_balance', minBalance: 5000 },
      { type: 'max_loan_multiple_of_savings', multiple: 3 },
    ],
  },
};

export const POLICY_TEMPLATES_BY_GROUP_TYPE: Record<string, Record<string, unknown>> = {
  ibimina: {
    meetings: DEFAULT_MEETINGS_POLICY,
    loans: { ...DEFAULT_LOANS_POLICY, defaultInterestRate: 0.03, defaultTermMonths: 6 },
  },
  savings_group: {
    meetings: DEFAULT_MEETINGS_POLICY,
    loans: DEFAULT_LOANS_POLICY,
  },
  cooperative: {
    meetings: {
      ...DEFAULT_MEETINGS_POLICY,
      fines: { ...DEFAULT_MEETINGS_POLICY.fines, rules: [{ trigger: 'absent', amount: 5000 }] },
    },
    loans: { ...DEFAULT_LOANS_POLICY, defaultInterestRate: 0.08, defaultTermMonths: 24 },
  },
  church_group: {
    meetings: { ...DEFAULT_MEETINGS_POLICY, fines: { ...DEFAULT_MEETINGS_POLICY.fines, enabled: false } },
    loans: DEFAULT_LOANS_POLICY,
  },
  other: {
    meetings: DEFAULT_MEETINGS_POLICY,
    loans: DEFAULT_LOANS_POLICY,
  },
};

export function defaultPolicyForModule(groupType: string, moduleKey: string): Record<string, unknown> {
  const template = POLICY_TEMPLATES_BY_GROUP_TYPE[groupType] ?? POLICY_TEMPLATES_BY_GROUP_TYPE.other!;
  return (template[moduleKey] as Record<string, unknown> | undefined) ?? {};
}

function deepMerge<T extends Record<string, unknown>>(base: T, override: Record<string, unknown>): T {
  const out = { ...base } as Record<string, unknown>;
  for (const [key, value] of Object.entries(override)) {
    if (value && typeof value === 'object' && !Array.isArray(value) && typeof out[key] === 'object' && out[key] && !Array.isArray(out[key])) {
      out[key] = deepMerge(out[key] as Record<string, unknown>, value as Record<string, unknown>);
    } else {
      out[key] = value;
    }
  }
  return out as T;
}

export function mergePolicy<T>(defaults: T, stored: Record<string, unknown> | null): T {
  if (!stored) return defaults;
  return deepMerge(defaults as Record<string, unknown>, stored) as T;
}
