import { Injectable } from '@nestjs/common';
import { MemberMessageRepository, type ListMemberMessagesFilter } from './repositories/member-message.repository';
import { MemberMessageNotFoundError, MemberMessageNotPendingError } from './domain/member-message.errors';
import type { MemberMessageRecord } from './domain/member-message.types';

export interface CallerContext {
  userId: string;
  membershipId: string;
  roleKey: string;
}

export interface CreateMemberMessageInput {
  subject: string;
  body: string;
  meetingId?: string;
}

@Injectable()
export class MemberMessagesService {
  constructor(private readonly repository: MemberMessageRepository) {}

  async list(
    orgId: string,
    caller: CallerContext,
    filter: Omit<ListMemberMessagesFilter, 'membershipId'>,
  ): Promise<{ items: MemberMessageRecord[]; total: number }> {
    return this.repository.list(orgId, {
      ...filter,
      membershipId: caller.roleKey === 'member' ? caller.membershipId : undefined,
    });
  }

  async get(orgId: string, caller: CallerContext, id: string): Promise<MemberMessageRecord> {
    return this.findOwnedOrThrow(orgId, caller, id);
  }

  /** Member path — membershipId is never taken from the request body. */
  async create(orgId: string, caller: CallerContext, input: CreateMemberMessageInput): Promise<MemberMessageRecord> {
    return this.repository.create({
      orgId,
      membershipId: caller.membershipId,
      meetingId: input.meetingId,
      subject: input.subject,
      body: input.body,
      submittedByUserId: caller.userId,
    });
  }

  async resolve(
    orgId: string,
    caller: CallerContext,
    id: string,
    resolutionNote: string,
    status: 'resolved' | 'dismissed' = 'resolved',
  ): Promise<MemberMessageRecord> {
    const message = await this.findOwnedOrThrow(orgId, caller, id);
    if (message.status !== 'pending') {
      throw new MemberMessageNotPendingError(message.status);
    }
    return this.repository.markResolved(id, caller.userId, resolutionNote, status);
  }

  /** A member can never see/act on another membership's message — 404s rather than 403s to avoid confirming existence. */
  private async findOwnedOrThrow(orgId: string, caller: CallerContext, id: string): Promise<MemberMessageRecord> {
    const record = await this.repository.findById(orgId, id);
    if (!record || (caller.roleKey === 'member' && record.membershipId !== caller.membershipId)) {
      throw new MemberMessageNotFoundError();
    }
    return record;
  }
}
