export type RotationQueueStatus = 'pending' | 'paid_out' | 'skipped' | 'paused' | 'replaced';

export interface RotationQueueRecord {
  id: string;
  orgId: string;
  contributionScheduleId: string | null;
  membershipId: string;
  memberFullName: string;
  position: number;
  scheduledPeriod: Date;
  status: RotationQueueStatus;
  paidOutTransactionId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
