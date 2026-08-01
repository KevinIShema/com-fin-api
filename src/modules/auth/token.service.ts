import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { AppConfig } from '../../config/configuration';
import type {
  JwtAccessPayload,
  JwtRefreshPayload,
  MembershipClaim,
  StaffClaim,
} from '../../common/auth/jwt-payload.interface';

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService<AppConfig, true>,
  ) {}

  /** Uses the default secret/TTL registered by CommonAuthModule (access token). */
  signAccessToken(
    userId: string,
    memberships: MembershipClaim[],
    staffOrg: StaffClaim | null,
    platformRole: string | null,
  ): string {
    const payload: JwtAccessPayload = { sub: userId, memberships, staffOrg, platformRole, type: 'access' };
    return this.jwtService.sign(payload);
  }

  /** Overrides secret/TTL per-call rather than registering a second JwtModule. */
  signRefreshToken(userId: string, orgId?: string): string {
    const jwtConfig = this.config.get('jwt', { infer: true });
    const payload: JwtRefreshPayload = { sub: userId, type: 'refresh', jti: randomUUID(), orgId };
    return this.jwtService.sign(payload, { secret: jwtConfig.refreshSecret, expiresIn: jwtConfig.refreshTtl });
  }

  verifyRefreshToken(token: string): JwtRefreshPayload {
    const jwtConfig = this.config.get('jwt', { infer: true });
    const payload = this.jwtService.verify<JwtRefreshPayload>(token, { secret: jwtConfig.refreshSecret });
    if (payload.type !== 'refresh') {
      throw new Error('Not a refresh token');
    }
    return payload;
  }

  /** Seconds until the given (just-signed) access token expires — derived from its own exp/iat, not re-parsed from config. */
  accessTokenExpiresIn(accessToken: string): number {
    const decoded = this.jwtService.decode(accessToken) as { iat: number; exp: number };
    return decoded.exp - decoded.iat;
  }
}
