import * as Joi from 'joi';

/**
 * The single source of truth for "what does this app need to boot, and what
 * happens if a value is missing." `abortEarly: false` (set where this schema
 * is registered, see config.module.ts) means every missing/invalid var is
 * reported in one pass, not just the first one hit — and Joi's default
 * `.required()` message is already exactly the per-variable, no-guessing
 * format wanted here: `"DATABASE_URL" is required`, not a generic
 * "Config validation failed." Every var below that's actually read at
 * runtime (see configuration.ts) must be `.required()` here, even if it
 * "usually" has a value — an optional-but-actually-required var is precisely
 * what turns a 10-second config fix into a confusing stack trace three
 * layers deep at boot (see DATABASE_PLATFORM_BYPASS_URL below, which used to
 * be marked optional and wasn't).
 */
export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  // Off 3000 on purpose — every com-fin-* frontend (com-fin-admin, com-fin-platform,
  // etc.) defaults to `next dev` on 3000 and auto-increments from there when it's
  // taken. Sharing 3000 with the API forced those portals onto a shifting port
  // (3001, 3002, ...) every run.
  PORT: Joi.number().default(4000),
  API_GLOBAL_PREFIX: Joi.string().default('api'),
  CORS_ORIGINS: Joi.string().allow('').default(''),

  // --- Postgres: three roles, three URLs (see docs/architecture/multi-tenancy.md) ---
  // DATABASE_URL: the com_fin_app runtime role. NOT the table owner, no
  // BYPASSRLS — every ordinary request runs through this connection, and RLS
  // policies apply to it in full. This is the one every request needs.
  DATABASE_URL: Joi.string().uri().required(),
  // DATABASE_MIGRATE_URL: the owner/migration role. Only read by the Prisma
  // CLI (`prisma migrate deploy`, scripts/bootstrap-db-roles.ts) — the
  // running app process never reads this at runtime, so it's fine for it to
  // be absent in a deployed environment that only runs `node dist/main`
  // (migrations are expected to run as a separate step/pipeline stage).
  DATABASE_MIGRATE_URL: Joi.string().uri().optional(),
  // DATABASE_PLATFORM_BYPASS_URL: the platform_bypass role (BYPASSRLS).
  // PlatformBypassPrismaService connects to this UNCONDITIONALLY at boot
  // (OnModuleInit, not lazy) — every environment needs a real value here,
  // there is no code path that "only sometimes" needs this connection.
  DATABASE_PLATFORM_BYPASS_URL: Joi.string().uri().required(),

  JWT_ACCESS_SECRET: Joi.string().min(16).required(),
  JWT_ACCESS_TTL: Joi.string().default('24h'),
  JWT_REFRESH_SECRET: Joi.string().min(16).required(),
  JWT_REFRESH_TTL: Joi.string().default('30d'),

  // --- Rate limiting (see common/throttler — Phase 6) ---
  // In-memory storage: correct per-instance, not shared across serverless
  // cold starts/multiple instances — see ThrottlerModule's own doc comment
  // for the upgrade path to Redis-backed storage.
  THROTTLE_TTL: Joi.number().default(60_000),
  THROTTLE_LIMIT: Joi.number().default(10),

  LOG_LEVEL: Joi.string().default('info'),

  // --- Mail (optional — when SMTP_HOST is unset, OTP is logged to console) ---
  SMTP_HOST: Joi.string().allow('').default(''),
  SMTP_PORT: Joi.number().default(587),
  SMTP_SECURE: Joi.string().valid('true', 'false').default('false'),
  SMTP_USER: Joi.string().allow('').default(''),
  SMTP_PASS: Joi.string().allow('').default(''),
  SMTP_FROM: Joi.string().allow('').default('Com-Fin <noreply@com-fin.local>'),

  ADMIN_PORTAL_URL: Joi.string().uri().allow('').default('http://localhost:3000'),
  PLATFORM_PORTAL_URL: Joi.string().uri().allow('').default('http://localhost:3001'),
});
