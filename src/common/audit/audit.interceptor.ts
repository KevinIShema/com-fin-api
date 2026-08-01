import { CallHandler, ExecutionContext, Injectable, Logger, NestInterceptor } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { Observable } from 'rxjs';
import { concatMap } from 'rxjs/operators';
import type { AuthenticatedUser, TenantRequestContext } from '../auth/jwt-payload.interface';
import { AUDITED_KEY, AuditedMeta } from './decorators/audited.decorator';
import { AuditLogRepository } from './audit-log.repository';

type AuditableRequest = Request & {
  user?: AuthenticatedUser;
  tenant?: TenantRequestContext;
  params: Record<string, string>;
};

/**
 * Writes a hash-chained audit_log row for every route marked @Audited(). Must be
 * registered AFTER TenancyInterceptor in app.module's APP_INTERCEPTOR list — global
 * interceptors nest like an onion (first-registered = outermost), so this needs to
 * execute its work (which needs TenantContextService's ALS to still be active)
 * while still inside TenancyInterceptor's `tenantContext.run()` scope, i.e. before
 * the request's transaction commits.
 *
 * Uses concatMap (not tap) deliberately: tap does not await an async callback
 * before letting the emission propagate upstream, which would let the outer
 * transaction start committing before the audit write actually finished.
 */
@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditLogRepository: AuditLogRepository,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.getAllAndOverride<AuditedMeta | undefined>(AUDITED_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!meta) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<AuditableRequest>();

    return next.handle().pipe(
      concatMap(async (result: unknown) => {
        const subjectId = this.extractSubjectId(result, request);
        if (!subjectId) {
          this.logger.warn(`@Audited('${meta.action}') route produced no subjectId to log — skipping audit write.`);
          return result;
        }

        const metadata = { method: request.method, path: request.originalUrl ?? request.url };
        const actorUserId = request.user?.id ?? null;

        if (request.tenant) {
          await this.auditLogRepository.writeTenantScoped(request.tenant.orgId, {
            actorUserId,
            action: meta.action,
            subjectType: meta.subjectType,
            subjectId,
            metadata,
          });
        } else {
          await this.auditLogRepository.writePlatformScoped({
            actorUserId,
            action: meta.action,
            subjectType: meta.subjectType,
            subjectId,
            metadata,
          });
        }

        return result;
      }),
    );
  }

  private extractSubjectId(result: unknown, request: AuditableRequest): string | undefined {
    if (result && typeof result === 'object' && 'id' in result && typeof (result as { id: unknown }).id === 'string') {
      return (result as { id: string }).id;
    }
    return request.params?.id;
  }
}
