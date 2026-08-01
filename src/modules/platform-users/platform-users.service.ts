import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { LoginHistoryRepository, type LoginHistoryEntryRecord } from '../auth/repositories/login-history.repository';
import { PlatformUserRepository, type ListUsersFilter, type UserRecord } from './repositories/platform-user.repository';
import { PlatformUserNotFoundError } from './domain/platform-user.errors';

export interface UserMembershipSummary {
  membershipId: string;
  orgId: string;
  orgName: string;
  roleKey: string;
  status: string;
  joinedAt: Date;
}

@Injectable()
export class PlatformUsersService {
  constructor(
    private readonly platformUserRepository: PlatformUserRepository,
    private readonly tenantContext: TenantContextService,
    private readonly loginHistoryRepository: LoginHistoryRepository,
  ) {}

  list(filter: ListUsersFilter): Promise<{ items: UserRecord[]; total: number }> {
    return this.platformUserRepository.list(filter);
  }

  async get(userId: string): Promise<UserRecord> {
    const user = await this.platformUserRepository.findById(userId);
    if (!user) {
      throw new PlatformUserNotFoundError();
    }
    return user;
  }

  async suspend(userId: string): Promise<UserRecord> {
    await this.get(userId);
    return this.platformUserRepository.setStatus(userId, 'suspended');
  }

  async reactivate(userId: string): Promise<UserRecord> {
    await this.get(userId);
    return this.platformUserRepository.setStatus(userId, 'active');
  }

  /**
   * A cross-org read of one specific user's memberships, on behalf of a
   * verified platform-role caller. Uses TenantContextService.withUserScope()
   * (sets app.current_user_id, not the platform_bypass role) — same mechanism
   * MembershipLookupRepository uses at login, just invoked here for a target
   * user chosen by platform staff rather than "the caller's own id". Safe: the
   * RLS policy only ever returns rows matching that specific user_id.
   */
  async listMemberships(userId: string): Promise<UserMembershipSummary[]> {
    await this.get(userId);
    return this.tenantContext.withUserScope(userId, async (tx) => {
      const rows = await tx.membership.findMany({
        where: { userId },
        include: { org: { select: { name: true } }, role: { select: { key: true } } },
        orderBy: { joinedAt: 'desc' },
      });
      return rows.map((row) => ({
        membershipId: row.id,
        orgId: row.orgId,
        orgName: row.org.name,
        roleKey: row.role.key,
        status: row.status,
        joinedAt: row.joinedAt,
      }));
    });
  }

  async listLoginHistory(userId: string): Promise<LoginHistoryEntryRecord[]> {
    await this.get(userId);
    return this.loginHistoryRepository.listForUser(userId);
  }
}
