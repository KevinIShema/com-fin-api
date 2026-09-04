import { mock, MockProxy } from 'jest-mock-extended';
import { OrganisationLifecycleService } from './organisation-lifecycle.service';
import { OrganisationRepository } from './repositories/organisation.repository';
import { OrganisationModuleRepository } from './repositories/organisation-module.repository';
import { AuditLogRepository } from '../../common/audit/audit-log.repository';
import { InvalidOrganisationTransitionError, OrganisationNotFoundError } from './domain/organisation.errors';
import type { OrganisationRecord } from './domain/organisation.types';

describe('OrganisationLifecycleService', () => {
  let organisationRepository: MockProxy<OrganisationRepository>;
  let moduleRepository: MockProxy<OrganisationModuleRepository>;
  let auditLogRepository: MockProxy<AuditLogRepository>;
  let service: OrganisationLifecycleService;

  const orgWithStatus = (status: OrganisationRecord['status']): OrganisationRecord => ({
    id: 'org-1',
    name: 'Kigali Savers',
    groupType: 'ibimina',
    district: 'Gasabo',
    currency: 'RWF',
    defaultLanguage: 'rw',
    status,
    maxMembers: null,
    maxMonthlyVolume: null,
    termsAndConditions: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  });

  beforeEach(() => {
    organisationRepository = mock<OrganisationRepository>();
    moduleRepository = mock<OrganisationModuleRepository>();
    moduleRepository.ensureDefaults.mockResolvedValue(undefined);
    auditLogRepository = mock<AuditLogRepository>();
    service = new OrganisationLifecycleService(organisationRepository, moduleRepository, auditLogRepository);
  });

  it('approves a pending organisation', async () => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus('pending'));
    organisationRepository.updateStatus.mockResolvedValue(orgWithStatus('active'));

    const result = await service.approve('org-1', 'staff-1');

    expect(result.status).toBe('active');
    expect(organisationRepository.updateStatus).toHaveBeenCalledWith('org-1', 'active');
    expect(moduleRepository.ensureDefaults).toHaveBeenCalledWith('org-1');
    expect(auditLogRepository.writeAsPlatformIntoOrgChain).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ actorUserId: 'staff-1', action: 'organisation.approved' }),
    );
  });

  it('rejects a pending organisation into archived, recording the reason', async () => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus('pending'));
    organisationRepository.updateStatus.mockResolvedValue(orgWithStatus('archived'));

    const result = await service.reject('org-1', 'staff-1', 'Duplicate registration.');

    expect(result.status).toBe('archived');
    expect(auditLogRepository.writeAsPlatformIntoOrgChain).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ action: 'organisation.rejected', metadata: { reason: 'Duplicate registration.' } }),
    );
  });

  it('suspends an active organisation', async () => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus('active'));
    organisationRepository.updateStatus.mockResolvedValue(orgWithStatus('suspended'));

    const result = await service.suspend('org-1', 'staff-1', 'Compliance review.');

    expect(result.status).toBe('suspended');
  });

  it('reactivates a suspended organisation', async () => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus('suspended'));
    organisationRepository.updateStatus.mockResolvedValue(orgWithStatus('active'));

    const result = await service.reactivate('org-1', 'staff-1');

    expect(result.status).toBe('active');
  });

  it.each<[OrganisationRecord['status']]>([['active'], ['suspended']])('archives a %s organisation', async (from) => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus(from));
    organisationRepository.updateStatus.mockResolvedValue(orgWithStatus('archived'));

    const result = await service.archive('org-1', 'staff-1');

    expect(result.status).toBe('archived');
  });

  it('rejects an invalid transition (e.g. approving an already-active organisation)', async () => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus('active'));

    await expect(service.approve('org-1', 'staff-1')).rejects.toThrow(InvalidOrganisationTransitionError);
    expect(organisationRepository.updateStatus).not.toHaveBeenCalled();
    expect(auditLogRepository.writeAsPlatformIntoOrgChain).not.toHaveBeenCalled();
  });

  it('unarchives an archived organisation back to active', async () => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus('archived'));
    organisationRepository.updateStatus.mockResolvedValue(orgWithStatus('active'));

    const result = await service.unarchive('org-1', 'staff-1');

    expect(result.status).toBe('active');
    expect(auditLogRepository.writeAsPlatformIntoOrgChain).toHaveBeenCalledWith(
      'org-1',
      expect.objectContaining({ actorUserId: 'staff-1', action: 'organisation.unarchived' }),
    );
  });

  it('rejects suspending or archiving an already-archived organisation', async () => {
    organisationRepository.findById.mockResolvedValue(orgWithStatus('archived'));

    await expect(service.suspend('org-1', 'staff-1', 'n/a')).rejects.toThrow(InvalidOrganisationTransitionError);
    await expect(service.archive('org-1', 'staff-1')).rejects.toThrow(InvalidOrganisationTransitionError);
    expect(organisationRepository.updateStatus).not.toHaveBeenCalled();
  });

  it('throws OrganisationNotFoundError for an unknown org id', async () => {
    organisationRepository.findById.mockResolvedValue(null);

    await expect(service.approve('missing-org', 'staff-1')).rejects.toThrow(OrganisationNotFoundError);
  });
});
