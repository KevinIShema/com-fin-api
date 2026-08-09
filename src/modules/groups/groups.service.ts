import { Injectable } from '@nestjs/common';
import { GroupRepository, type ListGroupsFilter } from './repositories/group.repository';
import { GroupNotFoundError } from './domain/group.errors';
import type { GroupRecord } from './domain/group.types';

export interface CreateGroupServiceInput {
  name: string;
  description?: string;
}

export interface UpdateGroupServiceInput {
  name?: string;
  description?: string;
  status?: string;
}

export type GroupView = GroupRecord & { memberCount: number };

@Injectable()
export class GroupsService {
  constructor(private readonly repository: GroupRepository) {}

  async list(orgId: string, filter: ListGroupsFilter): Promise<{ items: GroupView[]; total: number }> {
    return this.repository.list(orgId, filter);
  }

  async get(orgId: string, groupId: string): Promise<GroupView> {
    const record = await this.repository.findById(orgId, groupId);
    if (!record) throw new GroupNotFoundError();
    return record;
  }

  async create(orgId: string, input: CreateGroupServiceInput): Promise<GroupView> {
    return this.repository.create(orgId, input);
  }

  async update(orgId: string, groupId: string, input: UpdateGroupServiceInput): Promise<GroupView> {
    // findById first so a bad groupId (wrong org, or genuinely nonexistent)
    // surfaces as GroupNotFoundError rather than Prisma's own "record not
    // found to update" error reaching the client unmapped.
    await this.get(orgId, groupId);
    return this.repository.update(orgId, groupId, input);
  }
}
