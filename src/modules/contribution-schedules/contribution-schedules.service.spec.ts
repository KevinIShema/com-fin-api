import { mock, MockProxy } from 'jest-mock-extended';
import { ContributionSchedulesService } from './contribution-schedules.service';
import { ContributionScheduleRepository } from './repositories/contribution-schedule.repository';
import { ContributionScheduleNotFoundError } from './domain/contribution-schedule.errors';
import type { ContributionScheduleRecord } from './domain/contribution-schedule.types';

describe('ContributionSchedulesService', () => {
  let repository: MockProxy<ContributionScheduleRepository>;
  let service: ContributionSchedulesService;

  const orgId = 'org-1';
  const record: ContributionScheduleRecord = {
    id: 'schedule-1',
    orgId,
    groupId: null,
    name: 'Weekly savings',
    frequency: 'weekly',
    amountExpected: 5000n,
    startDate: new Date('2026-01-01'),
    endDate: null,
    status: 'active',
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  beforeEach(() => {
    repository = mock<ContributionScheduleRepository>();
    service = new ContributionSchedulesService(repository);
  });

  it('creates a schedule and serializes the BigInt amount as a plain number', async () => {
    repository.create.mockResolvedValue(record);

    const result = await service.create(orgId, { name: 'Weekly savings', frequency: 'weekly', amountExpected: 5000, startDate: '2026-01-01' });

    expect(repository.create).toHaveBeenCalledWith(orgId, expect.objectContaining({ amountExpected: 5000n }));
    expect(result.amountExpected).toBe(5000);
  });

  it('throws ContributionScheduleNotFoundError when the schedule does not exist in this org', async () => {
    repository.findById.mockResolvedValue(null);

    await expect(service.get(orgId, 'missing')).rejects.toThrow(ContributionScheduleNotFoundError);
  });

  it('lists schedules for the org, paginated', async () => {
    repository.list.mockResolvedValue({ items: [record], total: 1 });

    const result = await service.list(orgId, { page: 1, pageSize: 20 });

    expect(repository.list).toHaveBeenCalledWith(orgId, { page: 1, pageSize: 20 });
    expect(result.total).toBe(1);
    expect(result.items[0].amountExpected).toBe(5000);
  });

  it('updates a schedule and serializes the BigInt amount as a plain number', async () => {
    repository.update.mockResolvedValue({ ...record, name: 'Updated name', amountExpected: 6000n });

    const result = await service.update(orgId, 'schedule-1', { name: 'Updated name', amountExpected: 6000 });

    expect(repository.update).toHaveBeenCalledWith(orgId, 'schedule-1', expect.objectContaining({ amountExpected: 6000n }));
    expect(result.name).toBe('Updated name');
    expect(result.amountExpected).toBe(6000);
  });

  it('throws ContributionScheduleNotFoundError when updating a missing schedule', async () => {
    repository.update.mockResolvedValue(null);

    await expect(service.update(orgId, 'missing', { name: 'Nope' })).rejects.toThrow(ContributionScheduleNotFoundError);
  });
});
