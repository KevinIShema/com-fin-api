import { Global, Module } from '@nestjs/common';
import { PermissionRepository } from './permission.repository';
import { CaslAbilityFactory } from './casl-ability.factory';
import { RolePermissionSyncService } from './role-permission-sync.service';
import { RequiresPermissionGuard } from './guards/requires-permission.guard';
import { RequiresModuleGuard } from './guards/requires-module.guard';
import { RequiresPlatformRoleGuard } from './guards/requires-platform-role.guard';

@Global()
@Module({
  providers: [
    PermissionRepository,
    CaslAbilityFactory,
    RolePermissionSyncService,
    RequiresPermissionGuard,
    RequiresModuleGuard,
    RequiresPlatformRoleGuard,
  ],
  exports: [CaslAbilityFactory, RequiresPermissionGuard, RequiresModuleGuard, RequiresPlatformRoleGuard],
})
export class RbacModule {}
