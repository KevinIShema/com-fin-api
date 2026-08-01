import { Global, Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import type { AppConfig } from '../../config/configuration';
import { JwtAccessStrategy } from './strategies/jwt-access.strategy';
import { JwtAuthGuard } from './guards/jwt-auth.guard';

/**
 * Registers the shared JwtService (default-configured for access tokens) and the
 * passport-jwt access-token strategy used by the global JwtAuthGuard. Feature
 * AuthModule (register/login/refresh) reuses this JwtService and overrides
 * secret/expiresIn per-call for refresh tokens (see AuthService) rather than
 * registering a second JwtModule.
 */
@Global()
@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<AppConfig, true>) => ({
        secret: config.get('jwt', { infer: true }).accessSecret,
        signOptions: { expiresIn: config.get('jwt', { infer: true }).accessTtl },
      }),
    }),
  ],
  providers: [JwtAccessStrategy, JwtAuthGuard],
  exports: [JwtModule, PassportModule, JwtAuthGuard],
})
export class CommonAuthModule {}
