import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthenticatedUser, TenantRequestContext } from '../../auth/jwt-payload.interface';
import { CaslAbilityFactory } from '../casl-ability.factory';
import { REQUIRES_PERMISSION_KEY, RequiredPermission } from '../decorators/requires-permission.decorator';
import type { AppAbility } from '../ability.types';

type TenantRequest = Request & { user: AuthenticatedUser; tenant: TenantRequestContext; ability?: AppAbility };

@Injectable()
export class RequiresPermissionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly caslAbilityFactory: CaslAbilityFactory,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<RequiredPermission | undefined>(
      REQUIRES_PERMISSION_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!required) {
      return true;
    }

    const request = context.switchToHttp().getRequest<TenantRequest>();
    if (!request.tenant) {
      throw new ForbiddenException('No organisation context resolved for this request.');
    }

    const ability = await this.caslAbilityFactory.createForMembership({
      orgId: request.tenant.orgId,
      userId: request.user.id,
      membershipId: request.tenant.membershipId,
      roleKey: request.tenant.roleKey,
      extraRoleKeys: extraRoleKeysFor(request.user, request.tenant.orgId, request.tenant.roleKey),
    });
    request.ability = ability;

    if (!ability.can(required.action, required.subject)) {
      throw new ForbiddenException(`Missing permission: ${required.action} ${required.subject}`);
    }
    return true;
  }
}

function extraRoleKeysFor(user: AuthenticatedUser, orgId: string, activeRoleKey: string): string[] {
  const extras = new Set<string>();
  for (const staff of user.staffOrgs ?? []) {
    if (staff.orgId === orgId && staff.roleKey !== activeRoleKey) extras.add(staff.roleKey);
  }
  for (const membership of user.memberships ?? []) {
    if (membership.orgId === orgId && membership.roleKey !== activeRoleKey) extras.add(membership.roleKey);
  }
  return [...extras];
}
