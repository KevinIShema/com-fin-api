import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { NotificationPreferenceRecord } from '../domain/notification.types';

export interface UpdateNotificationPreferenceInput {
  paymentConfirmations: boolean;
  contributionReminders: boolean;
  meetingReminders: boolean;
  announcements: boolean;
}

@Injectable()
export class NotificationPreferenceRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async findByMembership(orgId: string, membershipId: string): Promise<NotificationPreferenceRecord | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.notificationPreference.findFirst({ where: { orgId, membershipId } });
    return row ? this.toRecord(row) : null;
  }

  /** Lazily provisioned — mirrors AccountService.ensureMemberSavingsAccount's own "create on first touch" pattern, defaulting to everything on. */
  async ensure(orgId: string, membershipId: string): Promise<NotificationPreferenceRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.notificationPreference.upsert({
      where: { orgId_membershipId: { orgId, membershipId } },
      update: {},
      create: { orgId, membershipId },
    });
    return this.toRecord(row);
  }

  async update(orgId: string, membershipId: string, input: UpdateNotificationPreferenceInput): Promise<NotificationPreferenceRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.notificationPreference.upsert({
      where: { orgId_membershipId: { orgId, membershipId } },
      update: {
        paymentConfirmations: input.paymentConfirmations,
        contributionReminders: input.contributionReminders,
        meetingReminders: input.meetingReminders,
        announcements: input.announcements,
      },
      create: { orgId, membershipId, ...input },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    membershipId: string;
    paymentConfirmations: boolean;
    contributionReminders: boolean;
    meetingReminders: boolean;
    announcements: boolean;
  }): NotificationPreferenceRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      membershipId: row.membershipId,
      paymentConfirmations: row.paymentConfirmations,
      contributionReminders: row.contributionReminders,
      meetingReminders: row.meetingReminders,
      announcements: row.announcements,
    };
  }
}
