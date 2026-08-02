import { randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import type { Params } from 'nestjs-pino';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AppConfig } from './configuration';

const REQUEST_ID_HEADER = 'x-request-id';

/**
 * The single request-correlation ID for the entire request lifecycle. This
 * is the one and only place a request ID is minted — everything downstream
 * (TenancyInterceptor's tenant-scoped store, AllExceptionsFilter's error
 * envelope, every structured log line for this request) reads it back from
 * `request.id`, which nestjs-pino/pino-http populate from this `genReqId`
 * return value. Before this existed, TenancyInterceptor minted its own
 * independent `randomUUID()` fallback — meaning the ID on an HTTP access log
 * line and the ID used internally for that same request's tenant context
 * were two different, uncorrelated values. Never add a second ID generator
 * anywhere else in the app; read `request.id`.
 */
function genReqId(req: IncomingMessage, res: ServerResponse): string {
  const existing = req.headers[REQUEST_ID_HEADER];
  const id = (Array.isArray(existing) ? existing[0] : existing) || randomUUID();
  res.setHeader(REQUEST_ID_HEADER, id);
  return id;
}

/**
 * Fields attached to every structured log line for a request, beyond
 * pino-http's own defaults (method, url, statusCode, responseTime are
 * already included automatically — see pino-http's serializers). `req.user`/
 * `req.tenant` are populated by JwtAuthGuard/OrgSelectedGuard earlier in the
 * pipeline; by the time a request-completed log line is emitted, both have
 * already run, so these are reliably present when applicable (both are
 * undefined for public/unauthenticated routes — pino simply omits undefined
 * props rather than logging `null`). `req.ip` is Express's own resolved
 * client IP — correct only because main.ts sets `trust proxy` so it's
 * parsed from X-Forwarded-For instead of resolving to Vercel's proxy itself.
 */
function customProps(req: IncomingMessage & { ip?: string; user?: { id: string }; tenant?: { orgId: string } }) {
  return {
    userId: req.user?.id,
    orgId: req.tenant?.orgId,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
  };
}

/**
 * Never let a secret leak into a log line. `req.headers.authorization`
 * covers the bearer JWT; `req.headers.cookie` covers nothing today (this API
 * is stateless/bearer-only, no cookies), included defensively so it's
 * already safe if that ever changes. Body field names are the exact set of
 * password/token fields across every request DTO in src/modules/auth/dto —
 * update this list if a new one is added there.
 */
const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  'req.body.password',
  'req.body.initialPassword',
  'req.body.refreshToken',
];

/**
 * `LoggerModule.forRootAsync()`'s factory — injects ConfigService rather than
 * reading `process.env` directly (the one process.env access point outside
 * this factory used to live in app.module.ts; configuration.ts's own doc
 * comment explains why every other file must go through ConfigService).
 */
export function loggerConfigFactory(config: ConfigService<AppConfig, true>): Params {
  const isProduction = config.get('env', { infer: true }) === 'production';
  return {
    pinoHttp: {
      level: config.get('logLevel', { infer: true }),
      genReqId,
      customProps,
      redact: { paths: REDACT_PATHS, censor: '[REDACTED]' },
      transport: isProduction ? undefined : { target: 'pino-pretty' },
    },
  };
}
