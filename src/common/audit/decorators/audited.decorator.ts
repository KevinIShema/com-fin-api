import { SetMetadata } from '@nestjs/common';

export const AUDITED_KEY = 'audited';

export interface AuditedMeta {
  action: string;
  subjectType: string;
}

/**
 * Marks a mutating route (create/update/delete, or an approval action) for
 * automatic audit logging by AuditInterceptor. `action` should read like
 * `<subject>.<verb>`, e.g. `'membership.role_change'`, `'transaction.create'`.
 */
export const Audited = (action: string, subjectType: string): MethodDecorator =>
  SetMetadata(AUDITED_KEY, { action, subjectType } satisfies AuditedMeta);
