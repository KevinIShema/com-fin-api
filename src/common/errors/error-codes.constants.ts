/**
 * The stable error-code taxonomy for the whole API. Decoupled from exception
 * *class names* on purpose — `NotFoundException`/`MembershipNotFoundError`
 * are implementation details that can be renamed in a refactor; `code` in the
 * response envelope is the one thing an API consumer (com-fin-admin,
 * com-fin-member-app, a support engineer pasting an error back) can rely on
 * staying put. New codes get added here as new failure modes are identified;
 * never invent an ad-hoc string inline in a controller/service/filter.
 */
export const ERROR_CODES = {
  // Generic HTTP-status-shaped fallbacks — used when nothing more specific applies.
  VALIDATION_FAILED: 'VALIDATION_FAILED',
  BAD_REQUEST: 'BAD_REQUEST',
  AUTH_UNAUTHORIZED: 'AUTH_UNAUTHORIZED',
  FORBIDDEN: 'FORBIDDEN',
  RESOURCE_NOT_FOUND: 'RESOURCE_NOT_FOUND',
  CONFLICT: 'CONFLICT',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',

  // Prisma-specific — see AllExceptionsFilter's mapPrismaError(). Never let a
  // raw Prisma/SQL error message reach the client; these are the translated,
  // safe-to-return equivalents.
  DB_UNIQUE_CONSTRAINT: 'DB_UNIQUE_CONSTRAINT',
  DB_FK_CONSTRAINT: 'DB_FK_CONSTRAINT',
  DB_UNAVAILABLE: 'DB_UNAVAILABLE',
  DB_ERROR: 'DB_ERROR',
} as const;

export type ErrorCode = (typeof ERROR_CODES)[keyof typeof ERROR_CODES] | string;

/**
 * Every domain error in src/modules/**\/domain/*.errors.ts (MembershipNotFoundError,
 * PaymentClaimNotPendingError, ...) reaches this filter already translated
 * into a generic Nest HttpException by the controller's catch block (e.g.
 * `throw new NotFoundException(err.message, { cause: err })`) — the specific
 * domain error survives only as `exception.cause`. This derives a
 * SCREAMING_SNAKE_CASE code from whichever class name is actually available
 * (the cause's, if the controller attached one, else the HttpException's own),
 * so every one of those ~30 domain error classes gets a distinct, stable code
 * for free — no per-class `code` property to add or keep in sync.
 * `MembershipNotFoundError` -> `MEMBERSHIP_NOT_FOUND`,
 * `PaymentClaimNotPendingError` -> `PAYMENT_CLAIM_NOT_PENDING`.
 */
export function deriveCodeFromClassName(className: string): string {
  const stripped = className.replace(/(Error|Exception)$/, '');
  return stripped
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1_$2')
    .toUpperCase();
}
