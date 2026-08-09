export type ContributionFrequency = 'weekly' | 'biweekly' | 'monthly';
export type ContributionScheduleStatus = 'active' | 'completed' | 'cancelled';

export interface ContributionScheduleRecord {
  id: string;
  orgId: string;
  /** null = org-wide (applies to every member), matching pre-Group behavior. */
  groupId: string | null;
  name: string;
  frequency: ContributionFrequency;
  /** Whole RWF. */
  amountExpected: bigint;
  startDate: Date;
  endDate: Date | null;
  status: ContributionScheduleStatus;
  createdAt: Date;
  updatedAt: Date;
}
