import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/**
 * role/permission/role_permission are platform-scoped tables (no org_id, no RLS) —
 * reading them never needs a tenant-scoped transaction, so this repository uses
 * PrismaService directly rather than TenantContextService.
 */
@Injectable()
export class PermissionRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findPermissionKeysForRoleKey(roleKey: string): Promise<Set<string>> {
    const rows = await this.prisma.rolePermission.findMany({
      where: { role: { key: roleKey } },
      select: { permission: { select: { key: true } } },
    });
    return new Set(rows.map((row) => row.permission.key));
  }
}
