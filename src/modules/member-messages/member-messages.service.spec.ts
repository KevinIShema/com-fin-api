import { mock, MockProxy } from 'jest-mock-extended';
import { MemberMessagesService } from './member-messages.service';
import { MemberMessageRepository } from './repositories/member-message.repository';
import { MemberMessageNotFoundError } from './domain/member-message.errors';
import type { MemberMessageListItemRecord, MemberMessageRecord } from './domain/member-message.types';

describe('MemberMessagesService', () => {
  let repository: MockProxy<MemberMessageRepository>;
  let service: MemberMessagesService;

  const orgId = 'org-1';
  const secretary = { userId: 'user-secretary', membershipId: 'staff-1', roleKey: 'secretary' };
  const member = { userId: 'user-member', membershipId: 'membership-1', roleKey: 'member' };
  const otherMember = { userId: 'user-member-2', membershipId: 'membership-2', roleKey: 'member' };

  const pendingMessage: MemberMessageRecord = {
    id: 'message-1',
    orgId,
    membershipId: 'membership-1',
    meetingId: 'meeting-1',
    subject: 'Requesting permission to miss Tuesday\'s meeting',
    body: 'I will be traveling for work.',
    status: 'pending',
    submittedByUserId: 'user-member',
    resolvedByUserId: null,
    resolvedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
    replies: [],
    awaitingStaffReply: true,
  };

  const pendingListItem: MemberMessageListItemRecord = {
    ...pendingMessage,
    replyCount: 0,
  };

  beforeEach(() => {
    repository = mock<MemberMessageRepository>();
    service = new MemberMessagesService(repository);
  });

  describe('create', () => {
    it('always submits under the caller\'s own membershipId, ignoring anything else on the input', async () => {
      repository.create.mockResolvedValue(pendingMessage);

      await service.create(orgId, member, { subject: 'Hello', body: 'World', meetingId: 'meeting-1' });

      expect(repository.create).toHaveBeenCalledWith(
        expect.objectContaining({ orgId, membershipId: member.membershipId, submittedByUserId: member.userId, meetingId: 'meeting-1' }),
      );
    });
  });

  describe('list', () => {
    it('scopes to the caller\'s own membershipId when the caller is a member', async () => {
      repository.list.mockResolvedValue({ items: [pendingListItem], total: 1 });

      await service.list(orgId, member, { page: 1, pageSize: 20 });

      expect(repository.list).toHaveBeenCalledWith(orgId, expect.objectContaining({ membershipId: member.membershipId }));
    });

    it('does not scope by membershipId when the caller is staff', async () => {
      repository.list.mockResolvedValue({ items: [pendingListItem], total: 1 });

      await service.list(orgId, secretary, { page: 1, pageSize: 20 });

      expect(repository.list).toHaveBeenCalledWith(orgId, expect.objectContaining({ membershipId: undefined }));
    });
  });

  describe('get', () => {
    it('404s (not 403s) when a member requests another membership\'s message', async () => {
      repository.findById.mockResolvedValue(pendingMessage);

      await expect(service.get(orgId, otherMember, 'message-1')).rejects.toThrow(MemberMessageNotFoundError);
    });

    it('returns the message for its own submitting member', async () => {
      repository.findById.mockResolvedValue(pendingMessage);

      const result = await service.get(orgId, member, 'message-1');

      expect(result).toEqual(pendingMessage);
    });
  });

  describe('replyAsMember', () => {
    it('appends a non-staff reply after confirming ownership', async () => {
      repository.findById.mockResolvedValue(pendingMessage);
      repository.addReply.mockResolvedValue({ ...pendingMessage, awaitingStaffReply: true });

      await service.replyAsMember(orgId, member, 'message-1', 'Following up on this.');

      expect(repository.addReply).toHaveBeenCalledWith({
        orgId,
        memberMessageId: 'message-1',
        authorUserId: member.userId,
        isStaffReply: false,
        message: 'Following up on this.',
      });
    });

    it('404s when a member tries to reply to another membership\'s message', async () => {
      repository.findById.mockResolvedValue(pendingMessage);

      await expect(service.replyAsMember(orgId, otherMember, 'message-1', 'Not mine.')).rejects.toThrow(
        MemberMessageNotFoundError,
      );
      expect(repository.addReply).not.toHaveBeenCalled();
    });
  });

  describe('replyAsStaff', () => {
    it('appends a staff reply', async () => {
      repository.findById.mockResolvedValue(pendingMessage);
      repository.addReply.mockResolvedValue({ ...pendingMessage, awaitingStaffReply: false });

      const result = await service.replyAsStaff(orgId, secretary, 'message-1', 'Approved — thanks for letting us know.');

      expect(repository.addReply).toHaveBeenCalledWith({
        orgId,
        memberMessageId: 'message-1',
        authorUserId: secretary.userId,
        isStaffReply: true,
        message: 'Approved — thanks for letting us know.',
      });
      expect(result.awaitingStaffReply).toBe(false);
    });
  });

  describe('updateStatus', () => {
    it('marks the message resolved, recording who and when', async () => {
      repository.findById.mockResolvedValue(pendingMessage);
      repository.updateStatus.mockResolvedValue({ ...pendingMessage, status: 'resolved', resolvedByUserId: secretary.userId });

      const result = await service.updateStatus(orgId, secretary, 'message-1', 'resolved');

      expect(repository.updateStatus).toHaveBeenCalledWith('message-1', 'resolved', secretary.userId);
      expect(result.status).toBe('resolved');
    });

    it('404s when staff tries to change status of a message outside this org', async () => {
      repository.findById.mockResolvedValue(null);

      await expect(service.updateStatus(orgId, secretary, 'missing', 'resolved')).rejects.toThrow(MemberMessageNotFoundError);
      expect(repository.updateStatus).not.toHaveBeenCalled();
    });
  });
});
