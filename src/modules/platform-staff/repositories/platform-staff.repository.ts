import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

export interface PlatformStaffMemberRecord {
  userId: string;
  fullName: string;
  email: string | null;
  phone: string | null;
  roleKey: string;
  status: string;
  grantedAt: Date;
}

/** `platform_membership`/`user`/`role` are all platform-scoped (no RLS) — plain PrismaService throughout. */
@Injectable()
export class PlatformStaffRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<PlatformStaffMemberRecord[]> {
    const rows = await this.prisma.platformMembership.findMany({
      include: { user: true, role: { select: { key: true } } },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map(this.toRecord);
  }

  async findByUserId(userId: string): Promise<PlatformStaffMemberRecord | null> {
    const row = await this.prisma.platformMembership.findUnique({
      where: { userId },
      include: { user: true, role: { select: { key: true } } },
    });
    return row ? this.toRecord(row) : null;
  }

  async grant(userId: string, roleId: string): Promise<PlatformStaffMemberRecord> {
    const row = await this.prisma.platformMembership.upsert({
      where: { userId },
      update: { roleId, status: 'active' },
      create: { userId, roleId },
      include: { user: true, role: { select: { key: true } } },
    });
    return this.toRecord(row);
  }

  async revoke(userId: string): Promise<void> {
    await this.prisma.platformMembership.delete({ where: { userId } });
  }

  private toRecord(row: {
    userId: string;
    status: string;
    createdAt: Date;
    user: { fullName: string; email: string | null; phone: string | null };
    role: { key: string };
  }): PlatformStaffMemberRecord {
    return {
      userId: row.userId,
      fullName: row.user.fullName,
      email: row.user.email,
      phone: row.user.phone,
      roleKey: row.role.key,
      status: row.status,
      grantedAt: row.createdAt,
    };
  }
}
