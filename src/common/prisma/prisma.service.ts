import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import type { AppConfig } from '../../config/configuration';

/**
 * Connects using the app runtime role (DATABASE_URL / com_fin_app) — NOT the
 * migration/owner role, and NOT platform_bypass. This client has no special
 * privileges: RLS policies apply to it in full, exactly like any other tenant
 * session. It is the base client `TenancyInterceptor` opens `$transaction()` on;
 * outside of a request, it's used only for boot-time health checks (which don't
 * touch any tenant table, so RLS's fail-closed behavior is a non-issue there).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  constructor(config: ConfigService<AppConfig, true>) {
    super({
      datasources: { db: { url: config.get('database', { infer: true }).url } },
    });
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Connected to Postgres as the app runtime role');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
