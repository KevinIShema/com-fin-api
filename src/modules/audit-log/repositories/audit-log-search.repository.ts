import { Injectable } from '@nestjs/common';
import { PlatformBypassPrismaService } from '../../../common/prisma/platform-bypass-prisma.service';

export interface AuditLogFilter {
  orgId?: string;
  actorUserId?: string;
  action?: string;
  subjectType?: string;
  from?: string;
  to?: string;
  page: number;
  pageSize: number;
}

export interface AuditLogEntryRecord {
  id: string;
  orgId: string | null;
  actorUserId: string | null;
  actorName: string | null;
  action: string;
  subjectType: string;
  subjectId: string;
  metadata: Record<string, unknown> | null;
  occurredAt: Date;
}

/**
 * Cross-org search over `audit_log` for the platform panel — a genuine "see
 * everything" read (unlike PlatformUsersService.listMemberships, which only
 * needs one user's own rows and can use TenantContextService.withUserScope()
 * instead). One of PlatformBypassPrismaService's documented legitimate
 * consumers.
 */
@Injectable()
export class AuditLogSearchRepository {
  constructor(private readonly platformBypass: PlatformBypassPrismaService) {}

  async search(filter: AuditLogFilter): Promise<{ items: AuditLogEntryRecord[]; total: number }> {
    const where = {
      ...(filter.orgId ? { orgId: filter.orgId } : {}),
      ...(filter.actorUserId ? { actorUserId: filter.actorUserId } : {}),
      ...(filter.action ? { action: filter.action } : {}),
      ...(filter.subjectType ? { subjectType: filter.subjectType } : {}),
      ...(filter.from || filter.to
        ? {
            occurredAt: {
              ...(filter.from ? { gte: new Date(filter.from) } : {}),
              ...(filter.to ? { lte: new Date(`${filter.to}T23:59:59.999Z`) } : {}),
            },
          }
        : {}),
    };

    const [rows, total] = await Promise.all([
      this.platformBypass.auditLog.findMany({
        where,
        include: { actor: { select: { fullName: true } } },
        orderBy: { occurredAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.platformBypass.auditLog.count({ where }),
    ]);

    return {
      items: rows.map((row) => ({
        id: row.id,
        orgId: row.orgId,
        actorUserId: row.actorUserId,
        actorName: row.actor?.fullName ?? null,
        action: row.action,
        subjectType: row.subjectType,
        subjectId: row.subjectId,
        metadata: (row.metadata as Record<string, unknown> | null) ?? null,
        occurredAt: row.occurredAt,
      })),
      total,
    };
  }
}
