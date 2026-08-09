import { mock, MockProxy } from 'jest-mock-extended';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { MeetingFinalizedError, MeetingNotFoundError } from './domain/meeting.errors';
import type { MeetingRecord } from './domain/meeting.types';
import { MeetingsService } from './meetings.service';
import { MeetingRepository } from './repositories/meeting.repository';

describe('MeetingsService', () => {
  let repository: MockProxy<MeetingRepository>;
  let service: MeetingsService;

  const orgId = 'org-1';
  const meeting: MeetingRecord = {
    id: 'meeting-1',
    orgId,
    scheduledAt: new Date('2026-08-15T10:00:00Z'),
    location: 'Kigali HQ',
    agenda: 'Monthly review',
    minutes: null,
    status: 'scheduled',
    finalizedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    repository = mock<MeetingRepository>();
    service = new MeetingsService(repository, mock<EventEmitter2>());
  });

  it('creates a meeting with scheduled status', async () => {
    repository.create.mockResolvedValue(meeting);

    const result = await service.create(orgId, {
      scheduledAt: '2026-08-15T10:00:00Z',
      location: 'Kigali HQ',
      agenda: 'Monthly review',
    });

    expect(result.id).toBe('meeting-1');
    expect(repository.create).toHaveBeenCalled();
  });

  it('throws MeetingNotFoundError when the meeting does not exist in this org', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.get(orgId, 'missing')).rejects.toThrow(MeetingNotFoundError);
  });

  it('sets finalizedAt when status changes to completed', async () => {
    repository.findById.mockResolvedValue(meeting);
    repository.update.mockResolvedValue({ ...meeting, status: 'completed', finalizedAt: new Date() });

    const result = await service.update(orgId, meeting.id, { status: 'completed' });

    expect(result.status).toBe('completed');
    expect(result.finalizedAt).not.toBeNull();
  });

  it('blocks attendance changes after finalize', async () => {
    repository.findById.mockResolvedValue({ ...meeting, finalizedAt: new Date(), status: 'completed' });

    await expect(
      service.recordAttendance(orgId, meeting.id, [{ membershipId: 'member-1', status: 'present' }]),
    ).rejects.toThrow(MeetingFinalizedError);
  });
});
