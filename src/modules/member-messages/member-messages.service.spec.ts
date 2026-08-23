import { mock, MockProxy } from 'jest-mock-extended';
import { MemberMessagesService } from './member-messages.service';
import { MemberMessageRepository } from './repositories/member-message.repository';
import { MemberMessageNotFoundError, MemberMessageNotPendingError } from './domain/member-message.errors';
import type { MemberMessageRecord } from './domain/member-message.types';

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
    resolutionNote: null,
    createdAt: new Date(),
    updatedAt: new Date(),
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
      repository.list.mockResolvedValue({ items: [pendingMessage], total: 1 });

      await service.list(orgId, member, { page: 1, pageSize: 20 });

      expect(repository.list).toHaveBeenCalledWith(orgId, expect.objectContaining({ membershipId: member.membershipId }));
    });

    it('does not scope by membershipId when the caller is staff', async () => {
      repository.list.mockResolvedValue({ items: [pendingMessage], total: 1 });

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

  describe('resolve', () => {
    it('marks a pending message resolved with the given note', async () => {
      repository.findById.mockResolvedValue(pendingMessage);
      repository.markResolved.mockResolvedValue({ ...pendingMessage, status: 'resolved', resolutionNote: 'Approved.' });

      const result = await service.resolve(orgId, secretary, 'message-1', 'Approved.');

      expect(repository.markResolved).toHaveBeenCalledWith('message-1', secretary.userId, 'Approved.', 'resolved');
      expect(result.status).toBe('resolved');
    });

    it('rejects resolving a message that is already decided', async () => {
      repository.findById.mockResolvedValue({ ...pendingMessage, status: 'resolved' });

      await expect(service.resolve(orgId, secretary, 'message-1', 'Too late.')).rejects.toThrow(MemberMessageNotPendingError);
    });
  });
});
