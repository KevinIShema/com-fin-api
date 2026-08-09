import {
  Body,
  Controller,
  ConflictException,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request } from 'express';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiCreatedResponse, ApiOkResponse, ApiTags, ApiUnauthorizedResponse } from '@nestjs/swagger';
import { Public } from '../../common/auth/decorators/public.decorator';
import { CurrentUser } from '../../common/auth/decorators/current-user.decorator';
import { SkipOrgContext } from '../../common/tenancy/decorators/skip-org-context.decorator';
import type { AuthenticatedUser } from '../../common/auth/jwt-payload.interface';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { SelectOrganisationDto } from './dto/select-organisation.dto';
import { AuthResponseDto, MembershipSummaryDto, SessionResponseDto } from './dto/auth-response.dto';
import {
  AccountAlreadyExistsError,
  AccountNotActiveError,
  EmailOrPhoneRequiredError,
  InvalidCredentialsError,
  NoActiveMembershipError,
  StaffMustUseEmailError,
} from './domain/auth.errors';
import type { AuthResult } from './auth.service';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  @ApiCreatedResponse({ type: AuthResponseDto })
  async register(@Body() dto: RegisterDto): Promise<AuthResponseDto> {
    try {
      return this.toResponse(await this.authService.register(dto));
    } catch (err) {
      if (err instanceof AccountAlreadyExistsError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof EmailOrPhoneRequiredError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  // Stricter than the global default (see throttler.config.ts) — this is the
  // actual brute-force target, so it gets its own tighter override rather
  // than relying on the limit sized for ordinary traffic across every route.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOkResponse({ type: AuthResponseDto })
  @ApiUnauthorizedResponse()
  async login(@Body() dto: LoginDto, @Req() req: Request): Promise<AuthResponseDto> {
    try {
      return this.toResponse(
        await this.authService.login({ ...dto, ipAddress: req.ip, userAgent: req.headers['user-agent'] }),
      );
    } catch (err) {
      if (err instanceof InvalidCredentialsError || err instanceof AccountNotActiveError) {
        throw new UnauthorizedException('Invalid credentials.');
      }
      if (err instanceof StaffMustUseEmailError) {
        throw new UnauthorizedException(err.message, { cause: err });
      }
      throw err;
    }
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: AuthResponseDto })
  async refresh(@Body() dto: RefreshTokenDto): Promise<AuthResponseDto> {
    try {
      return this.toResponse(await this.authService.refresh(dto.refreshToken));
    } catch (err) {
      if (err instanceof InvalidCredentialsError) throw new UnauthorizedException('Invalid or expired refresh token.');
      throw err;
    }
  }

  @SkipOrgContext()
  @Get('me')
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: [MembershipSummaryDto] })
  async me(@CurrentUser() user: AuthenticatedUser): Promise<ReturnType<AuthController['identityFromUser']>> {
    return this.identityFromUser(user);
  }

  /** Alias for `/auth/me` — matches the member-app and platform SDK contract. */
  @SkipOrgContext()
  @Get('session')
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: [MembershipSummaryDto] })
  async session(@CurrentUser() user: AuthenticatedUser): Promise<ReturnType<AuthController['identityFromUser']>> {
    return this.identityFromUser(user);
  }

  @SkipOrgContext()
  @Post('select-organisation')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: SessionResponseDto })
  async selectOrganisation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SelectOrganisationDto,
  ): Promise<SessionResponseDto> {
    return this.toSessionResponse(await this.selectOrgOrThrow(user.id, dto.orgId));
  }

  @SkipOrgContext()
  @Post('switch-organisation')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: SessionResponseDto })
  async switchOrganisation(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: SelectOrganisationDto,
  ): Promise<SessionResponseDto> {
    return this.toSessionResponse(await this.selectOrgOrThrow(user.id, dto.orgId));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SkipOrgContext()
  @ApiBearerAuth('access-token')
  async logout(): Promise<void> {
    // Access/refresh tokens are stateless bearer JWTs with no server-side
    // revocation store — the client discarding them is what actually ends the
    // session. This endpoint exists only to satisfy the shared API contract
    // (all three frontends call it on logout) and requires a valid access
    // token, same as any other authenticated route.
  }

  private identityFromUser(user: AuthenticatedUser) {
    return {
      userId: user.id,
      memberships: user.memberships,
      staffOrg: user.staffOrg,
      platformRole: user.platformRole,
    };
  }

  private async selectOrgOrThrow(userId: string, orgId: string): Promise<AuthResult> {
    try {
      return await this.authService.selectOrganisation(userId, orgId);
    } catch (err) {
      if (err instanceof NoActiveMembershipError) throw new ForbiddenException(err.message, { cause: err });
      throw err;
    }
  }

  private toSessionResponse(result: AuthResult): SessionResponseDto {
    return {
      accessToken: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      expiresIn: result.expiresIn,
      // selectOrgOrThrow always resolves with the just-selected org as active.
      activeOrgId: result.activeOrgId as string,
    };
  }

  private toResponse(result: AuthResult): AuthResponseDto {
    return {
      accessToken: result.tokens.accessToken,
      refreshToken: result.tokens.refreshToken,
      expiresIn: result.expiresIn,
      user: {
        id: result.user.id,
        email: result.user.email,
        phone: result.user.phone,
        fullName: result.user.fullName,
        preferredLanguage: result.user.preferredLanguage,
      },
      memberships: result.memberships,
      staffOrg: result.staffOrg,
      platformRole: result.platformRole,
      activeOrgId: result.activeOrgId,
    };
  }
}
