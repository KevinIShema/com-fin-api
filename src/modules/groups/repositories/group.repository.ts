import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { GroupRecord } from '../domain/group.types';

export interface ListGroupsFilter {
  page: number;
  pageSize: number;
}

export interface CreateGroupInput {
  name: string;
  description?: string;
}

export interface UpdateGroupInput {
  name?: string;
  description?: string;
  status?: string;
}

type GroupRow = {
  id: string;
  orgId: string;
  name: string;
  description: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  _count: { memberships: number };
};

@Injectable()
export class GroupRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async list(orgId: string, filter: ListGroupsFilter): Promise<{ items: (GroupRecord & { memberCount: number })[]; total: number }> {
    const tx = this.tenantContext.getClient();
    const [rows, total] = await Promise.all([
      tx.group.findMany({
        where: { orgId },
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
        include: { _count: { select: { memberships: true } } },
      }),
      tx.group.count({ where: { orgId } }),
    ]);
    return { items: rows.map(this.toRecord), total };
  }

  async findById(orgId: string, groupId: string): Promise<(GroupRecord & { memberCount: number }) | null> {
    const tx = this.tenantContext.getClient();
    const row = await tx.group.findFirst({
      where: { id: groupId, orgId },
      include: { _count: { select: { memberships: true } } },
    });
    return row ? this.toRecord(row) : null;
  }

  async create(orgId: string, input: CreateGroupInput): Promise<GroupRecord & { memberCount: number }> {
    const tx = this.tenantContext.getClient();
    const row = await tx.group.create({
      data: { orgId, name: input.name, description: input.description ?? null },
      include: { _count: { select: { memberships: true } } },
    });
    return this.toRecord(row);
  }

  // orgId is unused here (RLS scopes the update; see class doc comment on the
  // identical pattern in PaymentClaimRepository.markVerified/markRejected) —
  // kept in the signature for symmetry with every other method on this class
  // and because GroupsService.update() already verified the group belongs to
  // this org via get() immediately before calling this.
  async update(_orgId: string, groupId: string, input: UpdateGroupInput): Promise<GroupRecord & { memberCount: number }> {
    const tx = this.tenantContext.getClient();
    const row = await tx.group.update({
      where: { id: groupId },
      data: { name: input.name, description: input.description, status: input.status },
      include: { _count: { select: { memberships: true } } },
    });
    return this.toRecord(row);
  }

  private toRecord = (row: GroupRow): GroupRecord & { memberCount: number } => ({
    id: row.id,
    orgId: row.orgId,
    name: row.name,
    description: row.description,
    status: row.status as GroupRecord['status'],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    memberCount: row._count.memberships,
  });
}
