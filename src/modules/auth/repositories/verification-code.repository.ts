import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

export type VerificationCodePurpose = 'password_reset';

/** `verification_code` is platform-scoped (no org_id, no RLS) — plain PrismaService, same as LoginHistoryRepository. */
@Injectable()
export class VerificationCodeRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, purpose: VerificationCodePurpose, codeHash: string, expiresAt: Date): Promise<void> {
    await this.prisma.verificationCode.create({ data: { userId, purpose, codeHash, expiresAt } });
  }

  async invalidateActive(userId: string, purpose: VerificationCodePurpose): Promise<void> {
    await this.prisma.verificationCode.updateMany({
      where: { userId, purpose, consumedAt: null },
      data: { consumedAt: new Date() },
    });
  }

  /** The latest unconsumed, unexpired code for this user/purpose — there should only ever be zero or one, since issuing a new one supersedes any prior (see PasswordResetService). */
  async findActive(
    userId: string,
    purpose: VerificationCodePurpose,
  ): Promise<{ id: string; codeHash: string } | null> {
    const row = await this.prisma.verificationCode.findFirst({
      where: { userId, purpose, consumedAt: null, expiresAt: { gt: new Date() } },
      orderBy: { createdAt: 'desc' },
      select: { id: true, codeHash: true },
    });
    return row;
  }

  async consume(id: string): Promise<void> {
    await this.prisma.verificationCode.update({ where: { id }, data: { consumedAt: new Date() } });
  }
}
