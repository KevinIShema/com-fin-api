import { SetMetadata } from '@nestjs/common';
import type { Action, Subject } from '../ability.types';

export const REQUIRES_PERMISSION_KEY = 'requiresPermission';

export interface RequiredPermission {
  action: Action;
  subject: Subject;
}

/** Declares the CASL permission a route requires; enforced by RequiresPermissionGuard. */
export const RequiresPermission = (action: Action, subject: Subject): MethodDecorator =>
  SetMetadata(REQUIRES_PERMISSION_KEY, { action, subject } satisfies RequiredPermission);
