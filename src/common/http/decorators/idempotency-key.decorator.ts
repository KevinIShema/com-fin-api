import { BadRequestException, createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export const IDEMPOTENCY_KEY_HEADER = 'idempotency-key';

/**
 * Reads the required `Idempotency-Key` header for financial write endpoints
 * (see docs/api/conventions.md) — record/claim contribution, verify
 * contribution, approve loan. Missing header is a client error, not a
 * silently-generated key: idempotency is the caller's responsibility to
 * supply consistently across retries.
 */
export const IdempotencyKey = createParamDecorator((_data: unknown, ctx: ExecutionContext): string => {
  const request = ctx.switchToHttp().getRequest<Request>();
  const value = request.header(IDEMPOTENCY_KEY_HEADER);
  if (!value) {
    throw new BadRequestException(`Missing required ${IDEMPOTENCY_KEY_HEADER} header.`);
  }
  return value;
});
