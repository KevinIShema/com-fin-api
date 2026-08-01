import { SetMetadata } from '@nestjs/common';

export const SKIP_ORG_CONTEXT_KEY = 'skipOrgContext';

/**
 * Marks a route as requiring authentication but NOT an already-selected
 * organisation — e.g. `POST /auth/select-organisation`, `POST
 * /auth/switch-organisation`, "list my organisations". OrgSelectedGuard skips its
 * X-Org-Id/membership check and TenancyInterceptor skips opening an RLS-scoped
 * transaction for these routes; handlers that need org-scoped reads for a
 * *candidate* org (e.g. verifying a membership exists before confirming selection)
 * do so explicitly via `TenantContextService.withOrgScope()`.
 */
export const SkipOrgContext = (): MethodDecorator & ClassDecorator =>
  SetMetadata(SKIP_ORG_CONTEXT_KEY, true);
