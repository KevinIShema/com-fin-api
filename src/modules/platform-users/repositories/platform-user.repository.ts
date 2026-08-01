import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';

export interface ListUsersFilter {
  status?: string;
  q?: string;
  page: number;
  pageSize: number;
}

export interface UserRecord {
  id: string;
  email: string | null;
  phone: string | null;
  fullName: string;
  preferredLanguage: string;
  status: string;
  createdAt: Date;
  updatedAt: Date;
}

/** `user` is platform-scoped (no RLS) — plain PrismaService throughout. */
@Injectable()
export class PlatformUserRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(filter: ListUsersFilter): Promise<{ items: UserRecord[]; total: number }> {
    const where = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.q
        ? {
            OR: [
              { fullName: { contains: filter.q, mode: 'insensitive' as const } },
              { email: { contains: filter.q, mode: 'insensitive' as const } },
              { phone: { contains: filter.q } },
            ],
          }
        : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.user.count({ where }),
    ]);
    return { items: rows, total };
  }

  findById(userId: string): Promise<UserRecord | null> {
    return this.prisma.user.findUnique({ where: { id: userId } });
  }

  async setStatus(userId: string, status: string): Promise<UserRecord> {
    return this.prisma.user.update({ where: { id: userId }, data: { status } });
  }
}
