import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { ProfileController } from './profile.controller';
import { AuthService } from './auth.service';
import { PasswordService } from './password.service';
import { PasswordResetService } from './password-reset.service';
import { TokenService } from './token.service';
import { UserRepository } from './repositories/user.repository';
import { MembershipLookupRepository } from './repositories/membership-lookup.repository';
import { OrganisationStaffLookupRepository } from './repositories/organisation-staff-lookup.repository';
import { PlatformMembershipLookupRepository } from './repositories/platform-membership-lookup.repository';
import { LoginHistoryRepository } from './repositories/login-history.repository';
import { VerificationCodeRepository } from './repositories/verification-code.repository';
import { MFA_PROVIDER } from './mfa/mfa-provider.interface';
import { NoopMfaProvider } from './mfa/noop-mfa.provider';
import { PASSWORD_RESET_DELIVERY } from './delivery/password-reset-delivery.interface';
import { SmtpPasswordResetDeliveryProvider } from './delivery/smtp-password-reset-delivery.provider';

@Module({
  controllers: [AuthController, ProfileController],
  providers: [
    AuthService,
    PasswordService,
    PasswordResetService,
    TokenService,
    UserRepository,
    MembershipLookupRepository,
    OrganisationStaffLookupRepository,
    PlatformMembershipLookupRepository,
    LoginHistoryRepository,
    VerificationCodeRepository,
    { provide: MFA_PROVIDER, useClass: NoopMfaProvider },
    { provide: PASSWORD_RESET_DELIVERY, useClass: SmtpPasswordResetDeliveryProvider },
  ],
  exports: [AuthService, PasswordService, UserRepository, LoginHistoryRepository, OrganisationStaffLookupRepository],
})
export class AuthModule {}
