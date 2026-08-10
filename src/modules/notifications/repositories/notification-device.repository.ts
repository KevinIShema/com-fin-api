import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';

@Injectable()
export class NotificationDeviceRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  /** `expoPushToken` is globally unique — upsert re-attaches an existing token to this membership if the same device previously registered under a different one (e.g. re-login). */
  async register(orgId: string, membershipId: string, expoPushToken: string): Promise<void> {
    const tx = this.tenantContext.getClient();
    await tx.notificationDevice.upsert({
      where: { orgId_membershipId_expoPushToken: { orgId, membershipId, expoPushToken } },
      update: { updatedAt: new Date() },
      create: { orgId, membershipId, expoPushToken },
    });
  }

  /** No token argument in the contract this mirrors (NotificationsApi.unregisterDevice(orgId)) — removes every device this membership has registered. */
  async unregisterAllForMembership(orgId: string, membershipId: string): Promise<void> {
    const tx = this.tenantContext.getClient();
    await tx.notificationDevice.deleteMany({ where: { orgId, membershipId } });
  }
}
