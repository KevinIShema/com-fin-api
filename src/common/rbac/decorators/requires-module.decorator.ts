import { SetMetadata, type CustomDecorator } from '@nestjs/common';

export const REQUIRES_MODULE_KEY = 'requiresModule';

/** Declares the organisation_module key a route requires enabled; enforced by RequiresModuleGuard. */
export const RequiresModule = (moduleKey: string): CustomDecorator<string> =>
  SetMetadata(REQUIRES_MODULE_KEY, moduleKey);
