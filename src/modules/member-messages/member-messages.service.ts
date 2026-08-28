import { Injectable } from '@nestjs/common';
import { MemberMessageRepository, type ListMemberMessagesFilter } from './repositories/member-message.repository';
import { MemberMessageNotFoundError } from './domain/member-message.errors';
import type { MemberMessageListItemRecord, MemberMessageRecord, MemberMessageStatus } from './domain/member-message.types';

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
  ): Promise<{ items: MemberMessageListItemRecord[]; total: number }> {
    return this.repository.list(orgId, {
      ...filter,
      membershipId: caller.roleKey === 'member' ? caller.membershipId : undefined,
    });
  }

  async get(orgId: string, caller: CallerContext, id: string): Promise<MemberMessageRecord> {
    return this.findOwnedOrThrow(orgId, caller, id);
  }

  /** Member path — membershipId is never taken from the request body. Starts the thread. */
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

  /** The member follows up in their own thread. */
  async replyAsMember(orgId: string, caller: CallerContext, id: string, message: string): Promise<MemberMessageRecord> {
    await this.findOwnedOrThrow(orgId, caller, id);
    return this.repository.addReply({ orgId, memberMessageId: id, authorUserId: caller.userId, isStaffReply: false, message });
  }

  /** Org staff replies — visible to every staff role that can see this thread, not just the resolver. */
  async replyAsStaff(orgId: string, caller: CallerContext, id: string, message: string): Promise<MemberMessageRecord> {
    await this.findOwnedOrThrow(orgId, caller, id);
    return this.repository.addReply({ orgId, memberMessageId: id, authorUserId: caller.userId, isStaffReply: true, message });
  }

  /** Staff-only status change — the note now lives in the reply thread, not a separate free-text field. */
  async updateStatus(orgId: string, caller: CallerContext, id: string, status: MemberMessageStatus): Promise<MemberMessageRecord> {
    await this.findOwnedOrThrow(orgId, caller, id);
    return this.repository.updateStatus(id, status, caller.userId);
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
