import { randomUUID } from 'node:crypto';
import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Request, Response } from 'express';
import type { Logger as PinoLogger } from 'nestjs-pino';
import { deriveCodeFromClassName, ERROR_CODES } from './error-codes.constants';

/**
 * Standard error envelope for the whole API (no `api/conventions.md` exists in the
 * docs repo to follow, so this shape is this build's own convention — keep it stable,
 * it is part of what com-fin-api-sdk consumes). `requestId` is additive (added
 * alongside the pre-existing fields, nothing removed) — it's the same ID on
 * this request's structured log lines (see config/logger.config.ts), so an
 * error can always be traced back to its full request context by grepping
 * one value.
 */
export interface ErrorEnvelope {
  error: {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
    path: string;
    requestId: string;
    timestamp: string;
  };
}

// `id`/`log` are only guaranteed once nestjs-pino's request middleware has
// run. A request that fails upstream of that — e.g. rejected by the CORS
// middleware in main.ts, which is wired ahead of Nest's own module
// middleware — reaches this filter with neither set. Never assume either is
// present; that assumption is exactly what caused an unhandled rejection in
// production (this filter crashing on `request.log.error(...)` for a
// disallowed-origin request, instead of returning a normal error response).
type RequestWithLogger = Request & { id?: string; log?: PinoLogger };

const fallbackLogger = new Logger('AllExceptionsFilter');

const FIXED_EXCEPTION_CODES: Record<string, string> = {
  UnauthorizedException: ERROR_CODES.AUTH_UNAUTHORIZED,
  ForbiddenException: ERROR_CODES.FORBIDDEN,
  NotFoundException: ERROR_CODES.RESOURCE_NOT_FOUND,
  ConflictException: ERROR_CODES.CONFLICT,
  ThrottlerException: ERROR_CODES.RATE_LIMITED,
};

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<RequestWithLogger>();
    // Falls back to a freshly minted ID only when nestjs-pino's middleware
    // never ran for this request (see RequestWithLogger's doc comment) — the
    // normal case is always request.id, minted once by genReqId
    // (config/logger.config.ts) and never duplicated.
    const requestId = request.id ?? randomUUID();

    const { statusCode, code, message, details, logDetail } = this.resolve(exception);

    // Prefer the request's own pino logger (request.log) — it's what attaches
    // requestId/userId/orgId/ip/userAgent (config/logger.config.ts's
    // customProps) automatically to the error log line, the same way every
    // other log line for this request gets them. Fall back to a plain Nest
    // Logger when request.log isn't there (see RequestWithLogger's doc
    // comment) rather than assuming it always is — that assumption is what
    // caused an unhandled rejection in production.
    if (statusCode >= HttpStatus.INTERNAL_SERVER_ERROR) {
      if (request.log) request.log.error({ err: exception, code, requestId, detail: logDetail }, message);
      else fallbackLogger.error({ code, requestId, detail: logDetail, message }, exception instanceof Error ? exception.stack : undefined);
    } else {
      if (request.log) request.log.warn({ code, requestId, detail: logDetail }, message);
      else fallbackLogger.warn({ code, requestId, detail: logDetail, message });
    }

    const envelope: ErrorEnvelope = {
      error: { statusCode, code, message, details, path: request.originalUrl ?? request.url, requestId, timestamp: new Date().toISOString() },
    };

    response.status(statusCode).json(envelope);
  }

  private resolve(exception: unknown): {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
    logDetail?: unknown;
  } {
    const prismaMapped = this.mapPrismaError(exception);
    if (prismaMapped) return prismaMapped;

    if (exception instanceof HttpException) {
      const body = exception.getResponse();
      const className = exception.constructor.name;
      // @nestjs/throttler's own default message is the literal string
      // "ThrottlerException: Too Many Requests" (its class name baked into
      // the text) — replace it with a clean, client-appropriate message
      // rather than exposing that library-internal wording verbatim.
      const message = className === 'ThrottlerException' ? 'Too many requests. Please try again later.' : this.extractMessage(body);
      const details = this.extractDetails(body);
      // A domain error (e.g. MembershipNotFoundError) survives only as
      // `exception.cause` once a controller rethrows it as a generic Nest
      // HttpException (`throw new NotFoundException(err.message, { cause: err })`)
      // — prefer deriving the code from that original class when present, since
      // it's far more specific than the wrapping HttpException's own name.
      const cause = exception.cause;
      const code =
        cause instanceof Error && cause.constructor.name !== 'Error'
          ? deriveCodeFromClassName(cause.constructor.name)
          : FIXED_EXCEPTION_CODES[className] ??
            (className === 'BadRequestException' && Array.isArray(details) ? ERROR_CODES.VALIDATION_FAILED : undefined) ??
            deriveCodeFromClassName(className);
      return { statusCode: exception.getStatus(), code, message, details };
    }

    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: ERROR_CODES.INTERNAL_ERROR,
      message: 'Internal server error',
      logDetail: exception instanceof Error ? exception.stack : exception,
    };
  }

  /**
   * Never let a raw Prisma/SQL error message reach the client (both an
   * information-disclosure smell — table/column names, constraint internals —
   * and unhelpfully opaque to a frontend consumer). The full Prisma error
   * still goes to the log (`logDetail`) for whoever's actually debugging it.
   */
  private mapPrismaError(exception: unknown):
    | { statusCode: number; code: string; message: string; details?: unknown; logDetail?: unknown }
    | undefined {
    if (exception instanceof Prisma.PrismaClientKnownRequestError) {
      switch (exception.code) {
        case 'P2002': {
          const target = exception.meta?.target;
          const fields = Array.isArray(target) ? target.join(', ') : String(target ?? 'field');
          return {
            statusCode: HttpStatus.CONFLICT,
            code: ERROR_CODES.DB_UNIQUE_CONSTRAINT,
            message: `A record with this ${fields} already exists.`,
            logDetail: exception.message,
          };
        }
        case 'P2025':
          return {
            statusCode: HttpStatus.NOT_FOUND,
            code: ERROR_CODES.RESOURCE_NOT_FOUND,
            message: 'The requested record does not exist.',
            logDetail: exception.message,
          };
        case 'P2003':
          return {
            statusCode: HttpStatus.CONFLICT,
            code: ERROR_CODES.DB_FK_CONSTRAINT,
            message: 'This action references a record that does not exist or cannot be removed while still referenced.',
            logDetail: exception.message,
          };
        default:
          return {
            statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
            code: ERROR_CODES.DB_ERROR,
            message: 'A database error occurred.',
            logDetail: exception.message,
          };
      }
    }
    if (exception instanceof Prisma.PrismaClientInitializationError || exception instanceof Prisma.PrismaClientRustPanicError) {
      return {
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        code: ERROR_CODES.DB_UNAVAILABLE,
        message: 'The database is temporarily unavailable. Please try again.',
        logDetail: exception.message,
      };
    }
    return undefined;
  }

  private extractMessage(body: unknown): string {
    if (typeof body === 'string') return body;
    if (body && typeof body === 'object' && 'message' in body) {
      const msg = (body as { message: unknown }).message;
      return Array.isArray(msg) ? msg.join('; ') : String(msg);
    }
    return 'Unexpected error';
  }

  private extractDetails(body: unknown): unknown {
    if (body && typeof body === 'object' && 'message' in body && Array.isArray((body as { message: unknown }).message)) {
      return (body as { message: unknown[] }).message;
    }
    return undefined;
  }
}
