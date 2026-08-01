import * as Joi from 'joi';

export const validationSchema = Joi.object({
  NODE_ENV: Joi.string().valid('development', 'test', 'production').default('development'),
  // Off 3000 on purpose — every com-fin-* frontend (com-fin-admin, com-fin-platform,
  // etc.) defaults to `next dev` on 3000 and auto-increments from there when it's
  // taken. Sharing 3000 with the API forced those portals onto a shifting port
  // (3001, 3002, ...) every run.
  PORT: Joi.number().default(4000),
  API_GLOBAL_PREFIX: Joi.string().default('api'),
  CORS_ORIGINS: Joi.string().allow('').default(''),

  DATABASE_URL: Joi.string().uri().required(),
  DATABASE_MIGRATE_URL: Joi.string().uri().optional(),
  DATABASE_PLATFORM_BYPASS_URL: Joi.string().uri().optional(),

  REDIS_URL: Joi.string().uri().default('redis://localhost:6379'),

  JWT_ACCESS_SECRET: Joi.string().min(16).required(),
  JWT_ACCESS_TTL: Joi.string().default('15m'),
  JWT_REFRESH_SECRET: Joi.string().min(16).required(),
  JWT_REFRESH_TTL: Joi.string().default('30d'),

  STORAGE_DRIVER: Joi.string().valid('local', 's3').default('local'),
  STORAGE_LOCAL_ROOT: Joi.string().default('./var/storage'),
  STORAGE_S3_BUCKET: Joi.string().allow('').optional(),
  STORAGE_S3_REGION: Joi.string().allow('').optional(),
  STORAGE_S3_ENDPOINT: Joi.string().allow('').optional(),
  STORAGE_S3_ACCESS_KEY_ID: Joi.string().allow('').optional(),
  STORAGE_S3_SECRET_ACCESS_KEY: Joi.string().allow('').optional(),

  LOG_LEVEL: Joi.string().default('info'),
});
