import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { generateMemberCode } from '../../common/identity/member-code';
import { PasswordService } from '../auth/password.service';
import { UserRepository } from '../auth/repositories/user.repository';
import { PlatformStaffRepository, type PlatformStaffMemberRecord } from './repositories/platform-staff.repository';
import {
  InvalidPlatformRoleKeyError,
  PlatformStaffEmailRequiredError,
  PlatformStaffFullNameRequiredError,
  PlatformStaffIdentifierMustBeEmailError,
  PlatformStaffNotFoundError,
} from './domain/platform-staff.errors';

export interface InviteResult {
  staffMember: PlatformStaffMemberRecord;
  /** Present only when this invite created a brand-new account — show this once, it is never retrievable again. */
  temporaryPassword?: string;
}

const EMAIL_SHAPE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

@Injectable()
export class PlatformStaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformStaffRepository: PlatformStaffRepository,
    private readonly userRepository: UserRepository,
    private readonly passwordService: PasswordService,
  ) {}

  list(): Promise<PlatformStaffMemberRecord[]> {
    return this.platformStaffRepository.list();
  }

  /**
   * Grants platform access to an existing user, or creates a brand-new account
   * for a genuinely new hire — mirrors OrganisationsService.register()'s
   * founding-admin path (same PasswordService.generateTemporaryPassword() +
   * .hash(), same "return the plaintext once" contract). `user` carries no RLS
   * (see PlatformStaffRepository's own doc comment), so this needs no
   * platform_bypass connection, unlike the org founding-admin path.
   */
  async invite(identifier: string, roleKey: string, fullName?: string): Promise<InviteResult> {
    const role = await this.resolveRole(roleKey);
    const existing = await this.userRepository.findByEmailOrPhone(identifier);

    if (existing) {
      if (!existing.email) {
        throw new PlatformStaffEmailRequiredError();
      }
      const staffMember = await this.platformStaffRepository.grant(existing.id, role.id);
      return { staffMember };
    }

    if (!fullName) {
      throw new PlatformStaffFullNameRequiredError();
    }
    if (!EMAIL_SHAPE.test(identifier)) {
      throw new PlatformStaffIdentifierMustBeEmailError();
    }

    const temporaryPassword = this.passwordService.generateTemporaryPassword();
    const passwordHash = await this.passwordService.hash(temporaryPassword);
    const user = await this.prisma.user.create({
      data: { memberCode: generateMemberCode(), fullName, email: identifier, passwordHash },
    });
    const staffMember = await this.platformStaffRepository.grant(user.id, role.id);
    return { staffMember, temporaryPassword };
  }

  async assignRole(userId: string, roleKey: string): Promise<PlatformStaffMemberRecord> {
    const existing = await this.platformStaffRepository.findByUserId(userId);
    if (!existing) {
      throw new PlatformStaffNotFoundError();
    }
    const role = await this.resolveRole(roleKey);
    return this.platformStaffRepository.grant(userId, role.id);
  }

  async revoke(userId: string): Promise<void> {
    const existing = await this.platformStaffRepository.findByUserId(userId);
    if (!existing) {
      throw new PlatformStaffNotFoundError();
    }
    await this.platformStaffRepository.revoke(userId);
  }

  private async resolveRole(roleKey: string): Promise<{ id: string; key: string }> {
    const role = await this.prisma.role.findFirst({ where: { key: roleKey, scope: 'platform' } });
    if (!role) {
      throw new InvalidPlatformRoleKeyError(roleKey);
    }
    return role;
  }
}
