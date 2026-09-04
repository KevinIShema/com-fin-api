import { Injectable } from '@nestjs/common';
import { AuditLogRepository } from '../../common/audit/audit-log.repository';
import { OrganisationRepository } from './repositories/organisation.repository';
import { OrganisationModuleRepository } from './repositories/organisation-module.repository';
import { InvalidOrganisationTransitionError, OrganisationNotFoundError } from './domain/organisation.errors';
import { ORGANISATION_TRANSITIONS } from './domain/organisation.types';
import type { OrganisationRecord, OrganisationStatus } from './domain/organisation.types';

/**
 * The org approval/suspension/archive state machine (design decision: "reject"
 * has no dedicated status value in the schema's CHECK constraint, so it reuses
 * `archived` — the reason is captured in the audit trail, not a DB column).
 * Every transition here is platform-staff-initiated with no tenant session, so
 * its audit entry is written into the org's OWN chain via the platform_bypass
 * connection (AuditLogRepository.writeAsPlatformIntoOrgChain) rather than the
 * null-org platform chain — see that method's doc comment for why.
 */
@Injectable()
export class OrganisationLifecycleService {
  constructor(
    private readonly organisationRepository: OrganisationRepository,
    private readonly moduleRepository: OrganisationModuleRepository,
    private readonly auditLogRepository: AuditLogRepository,
  ) {}

  async approve(orgId: string, actorUserId: string): Promise<OrganisationRecord> {
    const updated = await this.transition(orgId, 'active', actorUserId, 'organisation.approved', null);
    // Backfill baseline modules for orgs registered before default-module
    // inserts were reliable (nested create under FORCE RLS was a no-op).
    await this.moduleRepository.ensureDefaults(orgId);
    return updated;
  }

  async reject(orgId: string, actorUserId: string, reason: string): Promise<OrganisationRecord> {
    return this.transition(orgId, 'archived', actorUserId, 'organisation.rejected', { reason });
  }

  async suspend(orgId: string, actorUserId: string, reason: string): Promise<OrganisationRecord> {
    return this.transition(orgId, 'suspended', actorUserId, 'organisation.suspended', { reason });
  }

  async reactivate(orgId: string, actorUserId: string): Promise<OrganisationRecord> {
    return this.transition(orgId, 'active', actorUserId, 'organisation.reactivated', null);
  }

  async archive(orgId: string, actorUserId: string): Promise<OrganisationRecord> {
    return this.transition(orgId, 'archived', actorUserId, 'organisation.archived', null);
  }

  /** Restores an archived org to 'active' — a distinct action name from `reactivate`
   * (which only ever starts from 'suspended') so the audit trail can tell the two apart. */
  async unarchive(orgId: string, actorUserId: string): Promise<OrganisationRecord> {
    return this.transition(orgId, 'active', actorUserId, 'organisation.unarchived', null);
  }

  private async transition(
    orgId: string,
    to: OrganisationStatus,
    actorUserId: string,
    action: string,
    metadata: Record<string, unknown> | null,
  ): Promise<OrganisationRecord> {
    const org = await this.organisationRepository.findById(orgId);
    if (!org) {
      throw new OrganisationNotFoundError();
    }
    if (!ORGANISATION_TRANSITIONS[org.status].includes(to)) {
      throw new InvalidOrganisationTransitionError(org.status, to);
    }

    const updated = await this.organisationRepository.updateStatus(orgId, to);
    await this.auditLogRepository.writeAsPlatformIntoOrgChain(orgId, {
      actorUserId,
      action,
      subjectType: 'Organisation',
      subjectId: orgId,
      metadata,
    });
    return updated;
  }
}
