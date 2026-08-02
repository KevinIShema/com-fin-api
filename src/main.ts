import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ForbiddenException, Logger as NestLogger, ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import compression from 'compression';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import type { AppConfig } from './config/configuration';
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

  return (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void): void => {
    // No Origin header at all — same-origin requests, curl, mobile/native clients.
    if (!origin) return callback(null, true);
    if (explicitOrigins.includes(origin)) return callback(null, true);
    if (isDev && LOCALHOST_ORIGIN.test(origin)) return callback(null, true);
    // A plain Error here reaches AllExceptionsFilter as a non-HttpException,
    // which maps to a generic 500 — indistinguishable from a real server
    // fault. ForbiddenException (still just an Error subclass, so `cors`'s
    // callback(err) contract doesn't care) gives a proper 403/FORBIDDEN
    // instead, so a CORS misconfiguration is immediately identifiable from
    // the client side instead of looking like a backend crash.
    callback(new ForbiddenException(`Origin ${origin} is not allowed by CORS.`));
  };
}

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  const config = app.get(ConfigService<AppConfig, true>);

  // Without this, Nest never fires OnModuleDestroy on SIGTERM, so
  // PrismaService/PlatformBypassPrismaService never $disconnect() on a
  // graceful platform shutdown/restart — connection-pool exhaustion risk,
  // worse on serverless where instances cycle constantly.
  app.enableShutdownHooks();

  app.useLogger(app.get(Logger));
  app.use(helmet());
  app.use(compression());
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

  const port = config.get('port', { infer: true });
  await app.listen(port);

  // A healthy boot previously logged nothing beyond Nest's default terse
  // "successfully started" line — no confirmation of which config values
  // actually loaded. DB connectivity is already confirmed separately by
  // PrismaService/PlatformBypassPrismaService's own onModuleInit logs; this
  // line is the rest of what "did this boot with the config I expect" needs
  // — one grep-able summary instead of piecing it together from silence.
  const corsOrigins = config.get('corsOrigins', { infer: true });
  const throttle = config.get('throttle', { infer: true });
  new NestLogger('Bootstrap').log(
    `com-fin-api v${config.get('version', { infer: true }).number} listening on port ${port} ` +
      `[env=${config.get('env', { infer: true })}, prefix=${config.get('globalPrefix', { infer: true })}, ` +
      `corsOrigins=${corsOrigins.length ? corsOrigins.join(',') : '(localhost only)'}, ` +
      `throttle=${throttle.limit}/${throttle.ttlMs}ms, jwtConfigured=true]`,
  );
}

bootstrap();
