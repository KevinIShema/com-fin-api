import { Module } from '@nestjs/common';
import { APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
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
import { HealthModule } from './health/health.module';

import { JwtAuthGuard } from './common/auth/guards/jwt-auth.guard';
import { OrgSelectedGuard } from './common/tenancy/guards/org-selected.guard';
import { OrganisationActiveGuard } from './common/tenancy/guards/organisation-active.guard';
import { RequiresModuleGuard } from './common/rbac/guards/requires-module.guard';
import { RequiresPermissionGuard } from './common/rbac/guards/requires-permission.guard';
import { RequiresPlatformRoleGuard } from './common/rbac/guards/requires-platform-role.guard';
import { TenancyInterceptor } from './common/tenancy/tenancy.interceptor';
import { AuditInterceptor } from './common/audit/audit.interceptor';

import { AuthModule } from './modules/auth/auth.module';
import { LedgerModule } from './modules/ledger/ledger.module';
import { OrganisationsModule } from './modules/organisations/organisations.module';
import { MembershipsModule } from './modules/memberships/memberships.module';
import { PlatformStaffModule } from './modules/platform-staff/platform-staff.module';
import { PlatformUsersModule } from './modules/platform-users/platform-users.module';
import { AuditLogSearchModule } from './modules/audit-log/audit-log.module';
import { PlatformDashboardModule } from './modules/platform-dashboard/platform-dashboard.module';
import { ContributionSchedulesModule } from './modules/contribution-schedules/contribution-schedules.module';
import { PendingContributionsModule } from './modules/pending-contributions/pending-contributions.module';
import { StatementsModule } from './modules/statements/statements.module';
import { LoanApplicationsModule } from './modules/loan-applications/loan-applications.module';
import { LoanRepaymentsModule } from './modules/loan-repayments/loan-repayments.module';
import { GroupsModule } from './modules/groups/groups.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { MeetingsModule } from './modules/meetings/meetings.module';
import { MemberDashboardModule } from './modules/member-dashboard/member-dashboard.module';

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
    PrismaModule,
    TenancyModule,
    CommonAuthModule,
    RbacModule,
    AuditModule,
    HealthModule,

    // --- Feature modules ---
    AuthModule,
    LedgerModule,
    OrganisationsModule,
    MembershipsModule,
    PlatformStaffModule,
    PlatformUsersModule,
    AuditLogSearchModule,
    PlatformDashboardModule,
    ContributionSchedulesModule,
    PendingContributionsModule,
    StatementsModule,
    LoanApplicationsModule,
    LoanRepaymentsModule,
    GroupsModule,
    NotificationsModule,
    MeetingsModule,
    MemberDashboardModule,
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
