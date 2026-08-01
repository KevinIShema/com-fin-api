import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { UserRepository } from '../auth/repositories/user.repository';
import { PlatformStaffRepository, type PlatformStaffMemberRecord } from './repositories/platform-staff.repository';
import {
  InvalidPlatformRoleKeyError,
  PlatformStaffEmailRequiredError,
  PlatformStaffIdentifierNotFoundError,
  PlatformStaffNotFoundError,
} from './domain/platform-staff.errors';

@Injectable()
export class PlatformStaffService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformStaffRepository: PlatformStaffRepository,
    private readonly userRepository: UserRepository,
  ) {}

  list(): Promise<PlatformStaffMemberRecord[]> {
    return this.platformStaffRepository.list();
  }

  async invite(identifier: string, roleKey: string): Promise<PlatformStaffMemberRecord> {
    const user = await this.userRepository.findByEmailOrPhone(identifier);
    if (!user) {
      throw new PlatformStaffIdentifierNotFoundError();
    }
    if (!user.email) {
      throw new PlatformStaffEmailRequiredError();
    }
    const role = await this.resolveRole(roleKey);
    return this.platformStaffRepository.grant(user.id, role.id);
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
