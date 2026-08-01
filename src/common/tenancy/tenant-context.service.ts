import { AsyncLocalStorage } from 'node:async_hooks';
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export type TenantPrismaClient = Prisma.TransactionClient;

export interface TenantStore {
  orgId: string;
  userId: string;
  membershipId: string;
  roleKey: string;
  requestId: string;
  tx: TenantPrismaClient;
}

/**
 * The load-bearing piece of multi-tenancy: repositories fetch "the current
 * request's RLS-scoped Prisma client" from here (via AsyncLocalStorage) instead of
 * injecting PrismaService directly. This deliberately avoids Nest's REQUEST-scoped
 * DI (which would force the entire module graph into request scope, with real
 * performance/complexity cost) in favour of Node's native AsyncLocalStorage, which
 * propagates correctly across `await` boundaries without threading a client
 * through every function signature.
 *
 * Enforced via an ESLint `no-restricted-imports` rule: only common/prisma,
 * common/tenancy, and database/ may import PrismaService directly.
 */
@Injectable()
export class TenantContextService {
  private readonly als = new AsyncLocalStorage<TenantStore>();

  constructor(private readonly prisma: PrismaService) {}

  run<T>(store: TenantStore, fn: () => T): T {
    return this.als.run(store, fn);
  }

  getStore(): TenantStore {
    const store = this.als.getStore();
    if (!store) {
      throw new Error(
        'TenantContextService.getStore() called outside of a tenant-scoped request. ' +
          'Repositories must only run within a request that passed through TenancyInterceptor ' +
          '— routes marked @Public()/@SkipOrgContext() have no tenant context.',
      );
    }
    return store;
  }

  /** The current request's transactional, RLS-scoped Prisma client. */
  getClient(): TenantPrismaClient {
    return this.getStore().tx;
  }

  /**
   * Opens a transaction, sets `app.current_org_id` for its duration via
   * parameterized `set_config` (never string interpolation — this is what makes it
   * injection-safe), and runs `fn` with the resulting transactional client.
   * `set_config(..., true)` is transaction-local: required because Postgres
   * connections are pooled, and a session-level SET would leak the setting to
   * whatever unrelated request reuses that connection next.
   */
  async withOrgScope<T>(orgId: string, fn: (tx: TenantPrismaClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_org_id', ${orgId}, true)`;
      return fn(tx);
    });
  }

  /**
   * Sets `app.current_user_id` (not `app.current_org_id`) for the duration of a
   * transaction. Exists for exactly one purpose: letting a not-yet-org-scoped
   * session (login, refresh — no organisation selected yet), or a verified
   * platform-role caller reading one specific user's cross-org memberships, read
   * that user's OWN `membership` rows across every organisation they belong to,
   * without resorting to the platform_bypass role. This works because
   * `membership`'s RLS policy has a second permissive clause — roughly
   * `OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid`
   * — scoped to `user_id`, so it can never expose another user's memberships, only
   * the caller's own, however many organisations that spans. See migration
   * `20260801130000_fix_membership_rls_user_scope_reset` for why that clause
   * NULLIFs the empty string: Postgres resets a transaction-local `set_config`
   * on a custom GUC to `''`, not NULL, once the connection is reused from the
   * pool — casting `''::uuid` throws, so every call site using this method (or
   * `withOrgScope()` on a connection that previously ran this method) depends on
   * that NULLIF guard being in place to avoid spurious errors.
   */
  async withUserScope<T>(userId: string, fn: (tx: TenantPrismaClient) => Promise<T>): Promise<T> {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT set_config('app.current_user_id', ${userId}, true)`;
      return fn(tx);
    });
  }
}
