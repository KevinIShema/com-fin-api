import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { ORG_ROLES, ROLE_PERMISSION_GRANTS, allPermissionKeys } from './role-permission.grants';

/**
 * Upserts the organisation role/permission catalogue at boot. Role grants used
 * to live only in `prisma:seed`, so environments that boarded organisations
 * after enquiry/member_message were added — without re-seeding — served
 * `Missing permission: create Enquiry` (and hid member messages behind the
 * same gap) even though the founding admin was org_admin.
 *
 * role/permission/role_permission have no RLS, so the app-role PrismaService
 * is the right client. Idempotent; safe to run on every process start.
 */
@Injectable()
export class RolePermissionSyncService implements OnApplicationBootstrap {
  private readonly logger = new Logger(RolePermissionSyncService.name);

  constructor(private readonly prisma: PrismaService) {}

  async onApplicationBootstrap(): Promise<void> {
    await this.sync();
  }

  async sync(): Promise<void> {
    const keys = allPermissionKeys();
    for (const key of keys) {
      await this.prisma.permission.upsert({ where: { key }, update: {}, create: { key } });
    }

    for (const role of ORG_ROLES) {
      const roleRow = await this.prisma.role.upsert({
        where: { key: role.key },
        update: { name: role.name, scope: 'organisation' },
        create: { key: role.key, name: role.name, scope: 'organisation' },
      });
      const grants = ROLE_PERMISSION_GRANTS[role.key];
      for (const permissionKey of grants) {
        const permission = await this.prisma.permission.findUniqueOrThrow({ where: { key: permissionKey } });
        await this.prisma.rolePermission.upsert({
          where: { roleId_permissionId: { roleId: roleRow.id, permissionId: permission.id } },
          update: {},
          create: { roleId: roleRow.id, permissionId: permission.id },
        });
      }
    }

    this.logger.log(`Synced ${keys.length} permission keys across ${ORG_ROLES.length} organisation roles`);
  }
}
