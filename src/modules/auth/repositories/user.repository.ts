import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { generateMemberCode } from '../../../common/identity/member-code';
import type { UserRecord } from '../domain/auth.types';

/**
 * `user` is a platform-scoped table (no org_id, no RLS) and Auth's routes
 * (register/login/refresh) run before any organisation is selected, so this
 * repository uses PrismaService directly rather than TenantContextService — there
 * is no per-request RLS-scoped transaction to join at this point in the pipeline.
 */
@Injectable()
export class UserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findByEmailOrPhone(identifier: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { phone: identifier }] },
    });
    return row ? this.toUserRecord(row) : null;
  }

  /** Login is email-only (no phone) — see LoginDto's @IsEmail() validator for the rationale. */
  async findByEmail(email: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { email } });
    return row ? this.toUserRecord(row) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { id } });
    return row ? this.toUserRecord(row) : null;
  }

  async create(input: {
    email?: string | null;
    phone?: string | null;
    passwordHash: string;
    fullName: string;
    preferredLanguage?: 'en' | 'rw';
  }): Promise<UserRecord> {
    // memberCode is generated randomly and independently of email/phone, so a
    // collision (astronomically unlikely at 6 chars over a 32-char alphabet,
    // but not impossible) is retried rather than allowed to fail registration.
    for (let attempt = 0; attempt < 5; attempt++) {
      try {
        const row = await this.prisma.user.create({
          data: {
            memberCode: generateMemberCode(),
            email: input.email ?? null,
            phone: input.phone ?? null,
            passwordHash: input.passwordHash,
            fullName: input.fullName,
            preferredLanguage: input.preferredLanguage ?? 'rw',
          },
        });
        return this.toUserRecord(row);
      } catch (err) {
        const isMemberCodeCollision =
          err instanceof Prisma.PrismaClientKnownRequestError &&
          err.code === 'P2002' &&
          (err.meta?.target as string[] | undefined)?.includes('member_code');
        if (!isMemberCodeCollision) throw err;
      }
    }
    throw new Error('Failed to generate a unique member code after 5 attempts.');
  }

  async findByMemberCode(memberCode: string): Promise<UserRecord | null> {
    const row = await this.prisma.user.findUnique({ where: { memberCode } });
    return row ? this.toUserRecord(row) : null;
  }

  async updatePreferredLanguage(userId: string, language: 'en' | 'rw'): Promise<UserRecord | null> {
    try {
      const row = await this.prisma.user.update({
        where: { id: userId },
        data: { preferredLanguage: language },
      });
      return this.toUserRecord(row);
    } catch {
      return null;
    }
  }

  async updatePasswordHash(userId: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  }

  async updateProfile(
    userId: string,
    input: { fullName?: string; email?: string; phone?: string },
  ): Promise<UserRecord> {
    const row = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      },
    });
    return this.toUserRecord(row);
  }

  async activateClaimedAccount(
    userId: string,
    input: { email?: string; phone?: string; passwordHash: string },
  ): Promise<UserRecord> {
    const row = await this.prisma.user.update({
      where: { id: userId },
      data: {
        ...(input.email !== undefined ? { email: input.email } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
        passwordHash: input.passwordHash,
        status: 'active',
      },
    });
    return this.toUserRecord(row);
  }

  private toUserRecord(row: {
    id: string;
    memberCode: string;
    email: string | null;
    phone: string | null;
    passwordHash: string;
    fullName: string;
    preferredLanguage: string;
    status: string;
    createdAt: Date;
    updatedAt: Date;
  }): UserRecord {
    return {
      id: row.id,
      memberCode: row.memberCode,
      email: row.email,
      phone: row.phone,
      passwordHash: row.passwordHash,
      fullName: row.fullName,
      preferredLanguage: row.preferredLanguage as 'en' | 'rw',
      status: row.status as 'active' | 'suspended' | 'deactivated',
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
