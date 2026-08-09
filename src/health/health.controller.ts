import { Controller, Get } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { ConfigService } from '@nestjs/config';
import { SkipThrottle } from '@nestjs/throttler';
import {
  HealthCheck,
  HealthCheckResult,
  HealthCheckService,
  HealthIndicatorResult,
  PrismaHealthIndicator,
} from '@nestjs/terminus';
import { Public } from '../common/auth/decorators/public.decorator';
import { PrismaService } from '../common/prisma/prisma.service';
import { PlatformBypassPrismaService } from '../common/prisma/platform-bypass-prisma.service';
import type { AppConfig } from '../config/configuration';

/**
 * Health/observability endpoints are exempt from ThrottlerGuard (global,
 * first in the guard chain — see app.module.ts) entirely. A monitoring or
 * uptime-check service polling /health/liveness on its own schedule has
 * nothing to do with the login-brute-force protection the throttler exists
 * for, and getting 429'd here would produce false "unhealthy" alerts against
 * a perfectly healthy instance.
 */
@SkipThrottle()
@ApiTags('health')
@Controller({ path: 'health', version: '1' })
export class HealthController {
  constructor(
    private readonly health: HealthCheckService,
    private readonly prismaIndicator: PrismaHealthIndicator,
    private readonly prisma: PrismaService,
    private readonly platformBypassPrisma: PlatformBypassPrismaService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /**
   * No dependency checks on purpose — this answers "is the process up and
   * able to handle a request at all," the question a platform's restart
   * policy needs answered fast and cheaply. A slow/down database should
   * trigger readiness failing (taking the instance out of the traffic
   * pool), not a restart — restarting a healthy process because its
   * database is briefly unreachable just adds cold-start churn on top of
   * the outage.
   */
  @Public()
  @Get('liveness')
  liveness(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /**
   * Checks both Postgres roles independently — `database` (com_fin_app)
   * alone being healthy says nothing about `platform_bypass`. A wrong
   * password or a dropped role for that connection would leave every
   * platform-panel endpoint 500ing while a single-indicator check reported
   * the app as fully healthy.
   */
  @Public()
  @Get('readiness')
  @HealthCheck()
  readiness(): Promise<HealthCheckResult> {
    return this.health.check([
      (): Promise<HealthIndicatorResult> => this.prismaIndicator.pingCheck('database', this.prisma),
      (): Promise<HealthIndicatorResult> =>
        this.prismaIndicator.pingCheck('platform_bypass', this.platformBypassPrisma),
    ]);
  }

  /** Alias for readiness — kept for anything already polling GET /health. */
  @Public()
  @Get()
  @HealthCheck()
  check(): Promise<HealthCheckResult> {
    return this.readiness();
  }

  /**
   * `commit` is null outside Vercel (e.g. local dev) — VERCEL_GIT_COMMIT_SHA
   * is injected automatically by Vercel's build system, not something this
   * app configures. See configuration.ts's `version` field.
   */
  @Public()
  @Get('version')
  version(): { version: string; commit: string | null; environment: string } {
    const version = this.config.get('version', { infer: true });
    return { version: version.number, commit: version.commit, environment: this.config.get('env', { infer: true }) };
  }

  /**
   * Non-secret config metadata only — booleans, counts, and limits, never a
   * URL, secret, or token. Exists so a misconfigured deploy (e.g. rate
   * limiting silently disabled, zero CORS origins configured) is visible
   * from one GET request instead of requiring log access.
   */
  @Public()
  @Get('config-status')
  configStatus(): {
    environment: string;
    corsOriginsConfigured: number;
    throttle: { ttlMs: number; limit: number };
    pagination: { defaultPage: number; defaultPageSize: number; maxPageSize: number };
    logLevel: string;
  } {
    return {
      environment: this.config.get('env', { infer: true }),
      corsOriginsConfigured: this.config.get('corsOrigins', { infer: true }).length,
      throttle: this.config.get('throttle', { infer: true }),
      pagination: this.config.get('pagination', { infer: true }),
      logLevel: this.config.get('logLevel', { infer: true }),
    };
  }
}
