export type ContributionFrequency = 'weekly' | 'biweekly' | 'monthly';
export type ContributionScheduleStatus = 'active' | 'completed' | 'cancelled';

export interface ContributionScheduleRecord {
  id: string;
  orgId: string;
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
