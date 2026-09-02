import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ScheduleModule } from '@nestjs/schedule';
import { LoggerModule } from 'nestjs-pino';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ConfigModule } from './config/config.module';
import { loggerConfigFactory } from './config/logger.config';
import { throttlerConfigFactory } from './common/throttler/throttler.config';
import type { AppConfig } from './config/configuration';
import { PrismaModule } from './common/prisma/prisma.module';
import { TenancyModule } from './common/tenancy/tenancy.module';
import { CommonAuthModule } from './common/auth/common-auth.module';
import { RbacModule } from './common/rbac/rbac.module';
import { AuditModule } from './common/audit/audit.module';
import { MailModule } from './common/mail/mail.module';
import { HealthModule } from './health/health.module';

import { JwtAuthGuard } from './common/auth/guards/jwt-auth.guard';
import { OrgSelectedGuard } from './common/tenancy/guards/org-selected.guard';
import { OrganisationActiveGuard } from './common/tenancy/guards/organisation-active.guard';
import { RequiresModuleGuard } from './common/rbac/guards/requires-module.guard';
import { RequiresPermissionGuard } from './common/rbac/guards/requires-permission.guard';
import { RequiresPlatformRoleGuard } from './common/rbac/guards/requires-platform-role.guard';
import { TenancyInterceptor } from './common/tenancy/tenancy.interceptor';
import { AuditInterceptor } from './common/audit/audit.interceptor';

import { V1Module } from './v1.module';

@Module({
  imports: [
    // --- Infra (order here doesn't affect the global guard/interceptor pipeline
    // order below, which is controlled explicitly by the providers array) ---
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => loggerConfigFactory(config),
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => throttlerConfigFactory(config),
    }),
    EventEmitterModule.forRoot(),
    ScheduleModule.forRoot(),
    PrismaModule,
    TenancyModule,
    CommonAuthModule,
    RbacModule,
    AuditModule,
    MailModule,
    HealthModule,

    // --- Versioned API surface (see v1.module.ts) ---
    V1Module,
  ],
  providers: [
    // Guards run in this order, before any interceptor: throttle -> authenticate
    // -> resolve org -> gate on org being active/approved -> gate on module
    // enablement -> gate on permission. ThrottlerGuard runs first, deliberately
    // ahead of everything else, so a flood is rejected on a cheap in-memory
    // counter check before any guard does auth verification or a DB round-trip
    // (OrganisationActiveGuard, RequiresPermissionGuard) on its behalf. Every
    // other guard is a no-op (returns true) for routes that don't declare its
    // relevant metadata (or, for OrganisationActiveGuard, for platform-role
    // callers — see its own doc comment).
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RequiresPlatformRoleGuard },
    { provide: APP_GUARD, useClass: OrgSelectedGuard },
    { provide: APP_GUARD, useClass: OrganisationActiveGuard },
    { provide: APP_GUARD, useClass: RequiresModuleGuard },
    { provide: APP_GUARD, useClass: RequiresPermissionGuard },

    // Interceptors nest like an onion (first-registered = outermost). Tenancy
    // MUST be registered before Audit: Audit's writes need TenantContextService's
    // ALS scope (opened by TenancyInterceptor) to still be active.
    { provide: APP_INTERCEPTOR, useClass: TenancyInterceptor },
    { provide: APP_INTERCEPTOR, useClass: AuditInterceptor },
  ],
})
export class AppModule {}
