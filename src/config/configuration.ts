export interface AppConfig {
  env: string;
  port: number;
  globalPrefix: string;
  corsOrigins: string[];
  database: {
    url: string;
    migrateUrl: string;
    platformBypassUrl: string;
  };
  redis: {
    url: string;
  };
  jwt: {
    accessSecret: string;
    accessTtl: string;
    refreshSecret: string;
    refreshTtl: string;
  };
  storage: {
    driver: 'local' | 's3';
    localRoot: string;
    s3: {
      bucket: string;
      region: string;
      endpoint: string;
      accessKeyId: string;
      secretAccessKey: string;
    };
  };
  logLevel: string;
}

export default (): AppConfig => ({
  env: process.env.NODE_ENV ?? 'development',
  port: parseInt(process.env.PORT ?? '4000', 10),
  globalPrefix: process.env.API_GLOBAL_PREFIX ?? 'api',
  corsOrigins: (process.env.CORS_ORIGINS ?? '').split(',').filter(Boolean),
  database: {
    url: process.env.DATABASE_URL ?? '',
    migrateUrl: process.env.DATABASE_MIGRATE_URL ?? '',
    platformBypassUrl: process.env.DATABASE_PLATFORM_BYPASS_URL ?? '',
  },
  redis: {
    url: process.env.REDIS_URL ?? 'redis://localhost:6379',
  },
  jwt: {
    accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
    accessTtl: process.env.JWT_ACCESS_TTL ?? '15m',
    refreshSecret: process.env.JWT_REFRESH_SECRET ?? '',
    refreshTtl: process.env.JWT_REFRESH_TTL ?? '30d',
  },
  storage: {
    driver: (process.env.STORAGE_DRIVER as 'local' | 's3') ?? 'local',
    localRoot: process.env.STORAGE_LOCAL_ROOT ?? './var/storage',
    s3: {
      bucket: process.env.STORAGE_S3_BUCKET ?? '',
      region: process.env.STORAGE_S3_REGION ?? '',
      endpoint: process.env.STORAGE_S3_ENDPOINT ?? '',
      accessKeyId: process.env.STORAGE_S3_ACCESS_KEY_ID ?? '',
      secretAccessKey: process.env.STORAGE_S3_SECRET_ACCESS_KEY ?? '',
    },
  },
  logLevel: process.env.LOG_LEVEL ?? 'info',
});
