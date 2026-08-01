import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';

/**
 * Standard error envelope for the whole API (no `api/conventions.md` exists in the
 * docs repo to follow, so this shape is this build's own convention — keep it stable,
 * it is part of what com-fin-api-sdk consumes).
 */
export interface ErrorEnvelope {
  error: {
    statusCode: number;
    code: string;
    message: string;
    details?: unknown;
    path: string;
    timestamp: string;
  };
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    const isHttpException = exception instanceof HttpException;
    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const body = isHttpException ? exception.getResponse() : undefined;
    const message = isHttpException
      ? this.extractMessage(body)
      : 'Internal server error';
    const code = isHttpException
      ? (exception.constructor.name ?? 'HttpException')
      : 'InternalServerError';

    if (!isHttpException) {
      this.logger.error(exception instanceof Error ? exception.stack : exception);
    }

    const envelope: ErrorEnvelope = {
      error: {
        statusCode,
        code,
        message,
        details: isHttpException ? this.extractDetails(body) : undefined,
        path: request.url,
        timestamp: new Date().toISOString(),
      },
    };

    response.status(statusCode).json(envelope);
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
    if (body && typeof body === 'object' && 'message' in body && Array.isArray((body as any).message)) {
      return (body as { message: unknown[] }).message;
    }
    return undefined;
  }
}
