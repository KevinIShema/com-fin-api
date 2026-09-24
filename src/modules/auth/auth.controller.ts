import {
  Body,
  Controller,
  ConflictException,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Patch,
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
import { PasswordResetService } from './password-reset.service';
import { RegisterDto } from './dto/register.dto';
import { ClaimAccountDto } from './dto/claim-account.dto';
import { LoginDto } from './dto/login.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import { SelectOrganisationDto } from './dto/select-organisation.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyResetCodeDto } from './dto/verify-reset-code.dto';
import { UpdateLanguageDto } from './dto/update-language.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ChangePasswordDto } from './dto/change-password.dto';
import { AuthResponseDto, MembershipSummaryDto, SessionResponseDto, UserSummaryDto } from './dto/auth-response.dto';
import {
  AccountAlreadyClaimedError,
  AccountAlreadyExistsError,
  AccountNotActiveError,
  EmailOrPhoneAlreadyInUseError,
  EmailOrPhoneRequiredError,
  InvalidCredentialsError,
  InvalidOrExpiredResetCodeError,
  MemberCodeNotFoundError,
  NoActiveMembershipError,
  StaffMustUseEmailError,
} from './domain/auth.errors';
import type { AuthResult } from './auth.service';

@ApiTags('auth')
@Controller({ path: 'auth', version: '1' })
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly passwordResetService: PasswordResetService,
  ) {}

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
  @Post('claim-account')
  @ApiCreatedResponse({ type: AuthResponseDto, description: 'Claims an offline/unclaimed member account using memberCode and binds phone/email with password.' })
  async claimAccount(@Body() dto: ClaimAccountDto): Promise<AuthResponseDto> {
    try {
      return this.toResponse(await this.authService.claimAccount(dto));
    } catch (err) {
      if (err instanceof MemberCodeNotFoundError) throw new NotFoundException(err.message, { cause: err });
      if (err instanceof AccountAlreadyClaimedError) throw new ConflictException(err.message, { cause: err });
      if (err instanceof EmailOrPhoneAlreadyInUseError) throw new ConflictException(err.message, { cause: err });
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

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  // Same rationale as login's override — this is exactly the kind of endpoint
  // a script would hammer to either enumerate accounts or spam the (currently
  // log-based) code delivery.
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async forgotPassword(@Body() dto: ForgotPasswordDto): Promise<void> {
    await this.passwordResetService.forgotPassword(dto.identifier);
  }

  @Public()
  @Post('verify-reset-code')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async verifyResetCode(@Body() dto: VerifyResetCodeDto): Promise<void> {
    try {
      await this.passwordResetService.verifyResetCode(dto.identifier, dto.code);
    } catch (err) {
      if (err instanceof InvalidOrExpiredResetCodeError) throw new UnauthorizedException(err.message, { cause: err });
      throw err;
    }
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  async resetPassword(@Body() dto: ResetPasswordDto): Promise<void> {
    try {
      await this.passwordResetService.resetPassword(dto.identifier, dto.code, dto.newPassword);
    } catch (err) {
      if (err instanceof InvalidOrExpiredResetCodeError) throw new UnauthorizedException(err.message, { cause: err });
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

  // Self-service only, deliberately: there is no equivalent route that takes
  // a userId — an org/platform admin cannot set another user's language.
  // Registration/member-creation flows default to 'en' when unspecified
  // (see UserRepository.create / MembershipsService.register) but this is
  // the only route that can ever change it after account creation.
  @SkipOrgContext()
  @Patch('me/language')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: UpdateLanguageDto })
  async updateMyLanguage(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateLanguageDto): Promise<UpdateLanguageDto> {
    await this.authService.updateOwnLanguage(user.id, dto.language);
    return dto;
  }

  // Self-service only, same as language above — no route takes a userId, so
  // nobody but the account owner can edit their own name/email/phone.
  @SkipOrgContext()
  @Patch('me')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOkResponse({ type: UserSummaryDto })
  async updateProfile(@CurrentUser() user: AuthenticatedUser, @Body() dto: UpdateProfileDto): Promise<UserSummaryDto> {
    try {
      const updated = await this.authService.updateProfile(user.id, dto);
      return {
        id: updated.id,
        memberCode: updated.memberCode,
        email: updated.email,
        phone: updated.phone,
        fullName: updated.fullName,
        preferredLanguage: updated.preferredLanguage,
      };
    } catch (err) {
      if (err instanceof EmailOrPhoneAlreadyInUseError) throw new ConflictException(err.message, { cause: err });
      throw err;
    }
  }

  @SkipOrgContext()
  @Patch('me/password')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiBearerAuth('access-token')
  async changePassword(@CurrentUser() user: AuthenticatedUser, @Body() dto: ChangePasswordDto): Promise<void> {
    try {
      await this.authService.changePassword(user.id, dto.currentPassword, dto.newPassword);
    } catch (err) {
      if (err instanceof InvalidCredentialsError) {
        throw new UnauthorizedException('Current password is incorrect.');
      }
      throw err;
    }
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
      staffOrgs: user.staffOrgs,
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
        memberCode: result.user.memberCode,
        email: result.user.email,
        phone: result.user.phone,
        fullName: result.user.fullName,
        preferredLanguage: result.user.preferredLanguage,
      },
      memberships: result.memberships,
      staffOrgs: result.staffOrgs,
      platformRole: result.platformRole,
      activeOrgId: result.activeOrgId,
    };
  }
}
