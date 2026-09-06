import { PAGINATION_DEFAULTS } from '../common/pagination/pagination.constants';
import { version as packageVersion } from '../../package.json';

/** Vercel sets `VERCEL=1` on Functions. Safe to call before ConfigModule exists. */
export function isVercelRuntime(): boolean {
  return Boolean(process.env.VERCEL);
}

export interface AppConfig {
  env: string;
  port: number;
  /** True when running as a Vercel Function (`VERCEL=1`). Skip `app.listen()`. */
  isVercel: boolean;
  globalPrefix: string;
  corsOrigins: string[];
  database: {
    url: string;
    migrateUrl: string;
    platformBypassUrl: string;
  };
  jwt: {
    accessSecret: string;
    accessTtl: string;
    refreshSecret: string;
    refreshTtl: string;
  };
  throttle: {
    ttlMs: number;
    limit: number;
  };
  pagination: {
    defaultPage: number;
    defaultPageSize: number;
    maxPageSize: number;
  };
  logLevel: string;
  mail: {
    enabled: boolean;
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass: string;
    from: string;
  };
  adminPortalUrl: string;
  platformPortalUrl: string;
  version: {
    number: string;
    commit: string | null;
  };
}

/**
 * The one place `process.env` is read in the entire app (the only sanctioned
 * exceptions are src/database/prisma/seed.ts, a standalone CLI script that runs
 * outside the Nest DI container and structurally cannot inject ConfigService,
 * and `isVercelRuntime()` above — main.ts has to know before ConfigModule
 * exists whether a failed boot may `process.exit`).
 * Every other file gets its configuration exclusively through
 * `ConfigService<AppConfig, true>` — never `process.env` directly. This
 * function only runs after validation.schema.ts has already confirmed every
 * required key is present, so the `?? ''` fallbacks below are unreachable for
 * required keys in practice; they exist only to satisfy TypeScript, since Joi
 * validates the raw process.env object, not this typed shape.
 */
export default (): AppConfig => ({
  env: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '4000', 10),
  isVercel: isVercelRuntime(),
  globalPrefix: process.env.API_GLOBAL_PREFIX ?? 'api',
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean),
  database: {
    url: process.env.DATABASE_URL ?? '',
    migrateUrl: process.env.DATABASE_MIGRATE_URL ?? '',
    platformBypassUrl: process.env.DATABASE_PLATFORM_BYPASS_URL ?? '',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
    accessTtl: process.env.JWT_ACCESS_TTL ?? '24h',
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? '',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '30d',
  },
  throttle: {
    ttlMs: parseInt(process.env.THROTTLE_TTL ?? '60000', 10),
    limit: parseInt(process.env.THROTTLE_LIMIT ?? '10', 10),
  },
  // Not read live per-request (see common/pagination/pagination-query.dto.ts —
  // class-validator decorator defaults must be static values, evaluated once
  // at class-definition time, not through an injected ConfigService), but
  // still sourced from this one config module rather than a magic number
  // sitting directly in the DTO.
  pagination: {
    defaultPage: PAGINATION_DEFAULTS.defaultPage,
    defaultPageSize: PAGINATION_DEFAULTS.defaultPageSize,
    maxPageSize: PAGINATION_DEFAULTS.maxPageSize,
  },
  logLevel: process.env.LOG_LEVEL ?? 'info',
  mail: {
    enabled: Boolean(process.env.SMTP_HOST),
    host: process.env.SMTP_HOST ?? '',
    port: parseInt(process.env.SMTP_PORT ?? '587', 10),
    secure: process.env.SMTP_SECURE === 'true',
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.SMTP_FROM ?? 'Com-Fin <noreply@com-fin.local>',
  },
  adminPortalUrl: process.env.ADMIN_PORTAL_URL || 'http://localhost:3000',
  platformPortalUrl: process.env.PLATFORM_PORTAL_URL || 'http://localhost:3001',
  // VERCEL_GIT_COMMIT_SHA is injected automatically by Vercel's build system —
  // no new env var to declare/document, and it's absent (null) in local dev,
  // which is expected, not an error (not declared in validation.schema.ts:
  // it's platform metadata, not something the app needs to function).
  version: {
    number: packageVersion,
    commit: process.env.VERCEL_GIT_COMMIT_SHA ?? null,
  },
});
