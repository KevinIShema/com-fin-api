import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';

export interface RotationPositionRecord {
  membershipId: string;
  memberName: string;
  position: number;
  status: string;
  scheduledPeriod: Date;
  isCurrentMember: boolean;
}

export interface RotationSummaryRecord {
  currentMemberPosition: number | null;
  totalPositions: number;
  nextPayoutPeriod: Date | null;
  queue: RotationPositionRecord[];
}

/**
 * Read-only, purpose-built for the member dashboard summary — not a general
 * RotationQueue module (no CRUD here; the `rotation_queue` table already has
 * seeded permission grants but no controller yet, deliberately out of scope
 * for this MVP pass per the build plan).
 */
@Injectable()
export class RotationSummaryRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async summaryForSchedule(orgId: string, contributionScheduleId: string, membershipId: string): Promise<RotationSummaryRecord> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.rotationQueue.findMany({
      where: { orgId, contributionScheduleId },
      include: { membership: { include: { user: { select: { fullName: true } } } } },
      orderBy: { position: 'asc' },
    });

    const queue: RotationPositionRecord[] = rows.map((row) => ({
      membershipId: row.membershipId,
      memberName: row.membership.user.fullName,
      position: row.position,
      status: row.status,
      scheduledPeriod: row.scheduledPeriod,
      isCurrentMember: row.membershipId === membershipId,
    }));

    const own = queue.find((entry) => entry.isCurrentMember);
    const nextPending = rows
      .filter((row) => row.status === 'pending')
      .sort((a, b) => a.scheduledPeriod.getTime() - b.scheduledPeriod.getTime())[0];

    return {
      currentMemberPosition: own?.position ?? null,
      totalPositions: queue.length,
      nextPayoutPeriod: nextPending?.scheduledPeriod ?? null,
      queue,
    };
  }
}
