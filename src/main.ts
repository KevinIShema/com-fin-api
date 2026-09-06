import 'reflect-metadata';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ForbiddenException, Logger as NestLogger, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { isVercelRuntime, type AppConfig } from './config/configuration';
import { AllExceptionsFilter } from './common/errors/all-exceptions.filter';

const LOCALHOST_ORIGIN = /^https?:\/\/(localhost|127\.0\.0\.1):\d+$/;

/**
 * Every com-fin-* portal (admin, platform, member-app, ...) is a `next dev`
 * instance that auto-increments its port whenever the one before it is taken —
 * there is no fixed set of dev origins to allowlist. In development, any
 * http(s)://localhost:<port>/127.0.0.1:<port> origin is allowed regardless of
 * which port it landed on; CORS_ORIGINS is only needed for non-localhost origins
 * (a deployed preview, a tunnel, etc.). Production has no localhost exemption —
 * CORS_ORIGINS is the only allowlist.
 */
function buildCorsOriginCheck(config: ConfigService<AppConfig, true>) {
  const explicitOrigins = config.get('corsOrigins', { infer: true });
  const isDev = config.get('env', { infer: true }) !== 'production';
  // A dedicated logger context ("Cors") so a rejection is immediately
  // greppable/filterable as coming from this specific check, distinct from
  // AllExceptionsFilter's own log line for the same event (this one fires
  // synchronously at rejection time, independent of whether request.log was
  // available downstream — see AllExceptionsFilter's fallback-logger comment).
  const logger = new NestLogger('Cors');

  return (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void): void => {
    // No Origin header at all — same-origin requests, curl, mobile/native clients.
    if (!origin) return callback(null, true);
    if (explicitOrigins.includes(origin)) return callback(null, true);
    if (isDev && LOCALHOST_ORIGIN.test(origin)) return callback(null, true);

    const configuredList = explicitOrigins.length ? explicitOrigins.join(', ') : '(none configured)';
    // Logged here, not just left to AllExceptionsFilter downstream, so the
    // rejection reason (received origin vs. the full configured allowlist)
    // is visible even if something else ever changes about how the filter
    // handles this exception — this is the one place that genuinely knows
    // both values at the moment of the decision.
    logger.warn(`Rejected origin "${origin}" — not in CORS_ORIGINS [${configuredList}]${isDev ? ' and not a recognized localhost origin' : ''}.`);
    // A plain Error here reaches AllExceptionsFilter as a non-HttpException,
    // which maps to a generic 500 — indistinguishable from a real server
    // fault. ForbiddenException (still just an Error subclass, so `cors`'s
    // callback(err) contract doesn't care) gives a proper 403/FORBIDDEN
    // instead, so a CORS misconfiguration is immediately identifiable from
    // the client side instead of looking like a backend crash. The message
    // names both the received origin and the configured allowlist — CORS
    // allowlists aren't secret (any browser can already discover them by
    // just making the request), so there's no information-disclosure cost
    // to naming them, and doing so turns "why was I rejected" into a
    // question answerable from the response body alone, no server access
    // needed.
    callback(new ForbiddenException(`Origin "${origin}" is not allowed by CORS. Configured origins: [${configuredList}].`));
  };
}

async function createApp(): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService<AppConfig, true>);

  // Without this, Nest never fires OnModuleDestroy on SIGTERM, so
  // PrismaService/PlatformBypassPrismaService never $disconnect() on a
  // graceful platform shutdown/restart — connection-pool exhaustion risk,
  // worse on serverless where instances cycle constantly.
  app.enableShutdownHooks();

  app.useLogger(app.get(Logger));
  // Trust exactly one hop of reverse proxy (Vercel's edge in production;
  // harmless in local dev, where no real proxy sits in front so no
  // X-Forwarded-For is normally received anyway). Without this, Express's
  // req.ip resolves to the proxy's own address for every request instead of
  // the real client — which breaks two things at once: the rate limiter
  // (ThrottlerGuard's default tracker is req.ip, so every client would share
  // one bucket instead of being limited individually) and IP-based audit/log
  // fields (login history, customProps.ip below) all recording the same
  // wrong address.
  app.set('trust proxy', 1);
  app.use(helmet());
  app.use(compression());
  // buildCorsOriginCheck() already allows any localhost origin in
  // development (see its own doc comment) — there is no dev-only friction
  // this needs an escape hatch for. A prior STRICT_CORS env var here
  // (origin: true when unset, i.e. allow ANY origin) bypassed the check
  // entirely unless explicitly opted into, and was read via raw
  // process.env rather than through ConfigService/Joi — reintroducing the
  // scattered, unvalidated config this app's config layer exists to
  // prevent. Removed; this is the one, single CORS policy for every
  // environment.
  app.enableCors({ origin: buildCorsOriginCheck(config), credentials: true });
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });
  app.setGlobalPrefix(config.get('globalPrefix', { infer: true }));
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Community Finance Platform API')
    .setDescription(
      'Multi-tenant backend for community finance groups (ROSCA/Ibimina, savings groups, cooperatives). ' +
        'This spec feeds the com-fin-api-sdk client generator directly.',
    )
    .setVersion('1.0')
    .addBearerAuth({ type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }, 'access-token')
    .addApiKey({ type: 'apiKey', name: 'X-Org-Id', in: 'header' }, 'selected-org')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document, {
    jsonDocumentUrl: 'api/docs-json',
  });

  return app;
}

function logBoot(config: ConfigService<AppConfig, true>, mode: 'listen' | 'serverless'): void {
  // A healthy boot previously logged nothing beyond Nest's default terse
  // "successfully started" line — no confirmation of which config values
  // actually loaded. DB connectivity is already confirmed separately by
  // PrismaService/PlatformBypassPrismaService's own onModuleInit logs; this
  // line is the rest of what "did this boot with the config I expect" needs
  // — one grep-able summary instead of piecing it together from silence.
  const corsOrigins = config.get('corsOrigins', { infer: true });
  const throttle = config.get('throttle', { infer: true });
  const port = config.get('port', { infer: true });
  new NestLogger('Bootstrap').log(
    `com-fin-api v${config.get('version', { infer: true }).number} ${
      mode === 'listen' ? `listening on port ${port}` : 'ready as a serverless handler'
    } ` +
      `[env=${config.get('env', { infer: true })}, prefix=${config.get('globalPrefix', { infer: true })}, ` +
      `corsOrigins=${corsOrigins.length ? corsOrigins.join(',') : '(localhost only)'}, ` +
      `throttle=${throttle.limit}/${throttle.ttlMs}ms, jwtConfigured=true]`,
  );
}

function failBoot(error: unknown): never {
  // Without this, any bootstrap failure — Joi config validation throwing
  // inside NestFactory.create(), or a provider's onModuleInit() rejecting
  // (e.g. PrismaService/PlatformBypassPrismaService failing to $connect())
  // — surfaces as a bare unhandled promise rejection: no indication of which
  // subsystem failed, and the process can be left in a half-initialized
  // zombie state instead of exiting. This is the last line of defense: log
  // clearly (message + stack), then exit non-zero so the platform's restart
  // policy/health checks see a fast, real failure instead of a silently
  // broken process still technically "running".
  //
  // On Vercel we rethrow instead of process.exit: exiting the function
  // process turns every request into a generic "failed to fetch" for the
  // browser, hiding the real boot error from the handler.
  new NestLogger('Bootstrap').error(
    `Application failed to start: ${error instanceof Error ? error.message : String(error)}`,
    error instanceof Error ? error.stack : undefined,
  );
  if (!isVercelRuntime()) {
    process.exit(1);
  }
  throw error instanceof Error ? error : new Error(String(error));
}

async function bootstrap(): Promise<NestExpressApplication> {
  const app = await createApp();
  const config = app.get(ConfigService<AppConfig, true>);

  if (config.get('isVercel', { infer: true })) {
    // Vercel Functions cannot bind a port. init() attaches middleware/routes
    // to the Express instance; the default-exported handler below forwards
    // each invocation into that instance.
    await app.init();
    logBoot(config, 'serverless');
    return app;
  }

  const port = config.get('port', { infer: true });
  await app.listen(port);
  logBoot(config, 'listen');
  return app;
}

const appPromise: Promise<NestExpressApplication> = bootstrap().catch(failBoot);

/**
 * Vercel's Node runtime requires a default export from `src/main.ts`. A
 * Nest `bootstrap()` that only `await app.listen()` is async, so by the time
 * listen() runs the module has already finished evaluating with no exports —
 * which is the "No exports found in module /var/task/src/main.js" crash
 * (browsers then report "failed to fetch").
 */
export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  const app = await appPromise;
  const instance = app.getHttpAdapter().getInstance() as (req: IncomingMessage, res: ServerResponse) => void;
  instance(req, res);
}
