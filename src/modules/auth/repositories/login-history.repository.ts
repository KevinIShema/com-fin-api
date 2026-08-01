import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

export type LoginOutcome = 'success' | 'failed_credentials' | 'failed_mfa';

export interface LoginHistoryEntryRecord {
  id: string;
  occurredAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  outcome: LoginOutcome;
}

/** `login_history` is platform-scoped (no org_id, no RLS) — plain PrismaService. */
@Injectable()
export class LoginHistoryRepository {
  constructor(private readonly prisma: PrismaService) {}

  async record(userId: string, outcome: LoginOutcome, ipAddress?: string, userAgent?: string): Promise<void> {
    await this.prisma.loginHistory.create({
      data: { userId, outcome, ipAddress: ipAddress ?? null, userAgent: userAgent ?? null },
    });
  }

  async listForUser(userId: string): Promise<LoginHistoryEntryRecord[]> {
    const rows = await this.prisma.loginHistory.findMany({
      where: { userId },
      orderBy: { occurredAt: 'desc' },
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      occurredAt: row.occurredAt,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent,
      outcome: row.outcome as LoginOutcome,
    }));
  }
}
