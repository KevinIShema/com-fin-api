import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { AuthenticatedUser } from '../../auth/jwt-payload.interface';
import { REQUIRES_PLATFORM_ROLE_KEY } from '../decorators/requires-platform-role.decorator';

type PlatformRequest = Request & { user: AuthenticatedUser };

@Injectable()
export class RequiresPlatformRoleGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const requiredRoleKeys = this.reflector.getAllAndOverride<string[] | undefined>(REQUIRES_PLATFORM_ROLE_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoleKeys) {
      return true;
    }

    const request = context.switchToHttp().getRequest<PlatformRequest>();
    const platformRole = request.user.platformRole;
    if (!platformRole || (requiredRoleKeys.length > 0 && !requiredRoleKeys.includes(platformRole))) {
      throw new ForbiddenException('This route requires a platform-portal role.');
    }
    return true;
  }
}
