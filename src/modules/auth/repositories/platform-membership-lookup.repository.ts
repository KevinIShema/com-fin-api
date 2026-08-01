import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

/**
 * `platform_membership` is a platform-scoped table (no org_id, no RLS), same as
 * `user` — this repository uses PrismaService directly rather than
 * TenantContextService, same rationale as UserRepository.
 */
@Injectable()
export class PlatformMembershipLookupRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findActiveRoleKeyForUser(userId: string): Promise<string | null> {
    const row = await this.prisma.platformMembership.findFirst({
      where: { userId, status: 'active' },
      select: { role: { select: { key: true } } },
    });
    return row?.role.key ?? null;
  }
}
