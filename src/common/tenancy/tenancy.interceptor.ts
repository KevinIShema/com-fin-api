import {
  CallHandler,
  ExecutionContext,
  Injectable,
  InternalServerErrorException,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { firstValueFrom, from, Observable } from 'rxjs';
import { IS_PUBLIC_KEY } from '../auth/decorators/public.decorator';
import type { AuthenticatedUser, TenantRequestContext } from '../auth/jwt-payload.interface';
import { SKIP_ORG_CONTEXT_KEY } from './decorators/skip-org-context.decorator';
import { TenantContextService } from './tenant-context.service';

/**
 * Wraps the rest of the request pipeline in a single Postgres transaction with
 * `app.current_org_id` set, and makes that transactional client available to every
 * repository via AsyncLocalStorage (TenantContextService). Must run as an
 * interceptor, not a guard: it needs to stay open for the handler's full duration
 * and commit/rollback based on the handler's outcome, which is exactly the "wrap
 * next.handle()" shape interceptors provide and guards don't.
 *
 * Constraint every module must respect: no slow I/O (PDF rendering, external HTTP
 * calls) inside this transaction — commit DB work first, do slow work after.
 */
@Injectable()
export class TenancyInterceptor implements NestInterceptor {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly reflector: Reflector,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const skipOrgContext = this.reflector.getAllAndOverride<boolean>(SKIP_ORG_CONTEXT_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic || skipOrgContext) {
      return next.handle();
    }

    const request = context
      .switchToHttp()
      .getRequest<Request & { id: string; tenant?: TenantRequestContext; user?: AuthenticatedUser }>();
    const tenant = request.tenant;
    if (!tenant) {
      throw new InternalServerErrorException(
        'TenancyInterceptor ran without request.tenant set. OrgSelectedGuard must run before this ' +
          'interceptor for every route not marked @Public()/@SkipOrgContext().',
      );
    }
    // request.id is minted exactly once, by pino-http's genReqId (see
    // config/logger.config.ts) — the same ID that tags every structured log
    // line for this request and, via AllExceptionsFilter, any error envelope
    // it produces. Never mint a second ID here; that was the bug this
    // replaced (an independent randomUUID() fallback that never matched what
    // was actually logged for the request).
    const requestId = request.id;
    const userId = request.user?.id;
    if (!userId) {
      throw new InternalServerErrorException('TenancyInterceptor ran without request.user set (JwtAuthGuard must run first).');
    }

    return from(
      this.tenantContext.withOrgScope(tenant.orgId, (tx) =>
        this.tenantContext.run({ ...tenant, userId, tx, requestId }, () => firstValueFrom(next.handle())),
      ),
    );
  }
}
