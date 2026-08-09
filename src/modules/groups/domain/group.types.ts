export type GroupStatus = 'active' | 'archived';

export interface GroupRecord {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  status: GroupStatus;
  createdAt: Date;
  updatedAt: Date;
}
