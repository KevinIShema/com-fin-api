import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import type { OrganisationMemberNoticeEvent } from '../notifications/notification-events.listener';
import { OrganisationRepository } from '../organisations/repositories/organisation.repository';
import { OrganisationModuleRepository } from '../organisations/repositories/organisation-module.repository';
import {
  DEFAULT_LOANS_POLICY,
  DEFAULT_MEETINGS_POLICY,
  defaultPolicyForModule,
  mergePolicy,
} from './policy.templates';
import type { LoansModulePolicy, MeetingsModulePolicy } from './domain/policy.types';

@Injectable()
export class PolicyService {
  constructor(
    private readonly organisationRepository: OrganisationRepository,
    private readonly moduleRepository: OrganisationModuleRepository,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  async getMeetingsPolicy(orgId: string): Promise<MeetingsModulePolicy> {
    const org = await this.organisationRepository.findById(orgId);
    const groupType = org?.groupType ?? 'other';
    const defaults = mergePolicy(
      DEFAULT_MEETINGS_POLICY,
      defaultPolicyForModule(groupType, 'meetings') as Partial<MeetingsModulePolicy>,
    );
    const modules = await this.moduleRepository.listForOrg(orgId);
    const row = modules.find((m) => m.moduleKey === 'meetings');
    return mergePolicy(defaults, (row?.config as Record<string, unknown> | null) ?? null);
  }

  async getLoansPolicy(orgId: string): Promise<LoansModulePolicy> {
    const org = await this.organisationRepository.findById(orgId);
    const groupType = org?.groupType ?? 'other';
    const defaults = mergePolicy(
      DEFAULT_LOANS_POLICY,
      defaultPolicyForModule(groupType, 'loans') as Partial<LoansModulePolicy>,
    );
    const modules = await this.moduleRepository.listForOrg(orgId);
    const row = modules.find((m) => m.moduleKey === 'loans');
    return mergePolicy(defaults, (row?.config as Record<string, unknown> | null) ?? null);
  }

  async updateModuleConfig(
    orgId: string,
    moduleKey: string,
    config: Record<string, unknown>,
    options?: { notifyMembers?: boolean },
  ) {
    const result = await this.moduleRepository.updateConfig(orgId, moduleKey, config);

    if (options?.notifyMembers) {
      const notice: OrganisationMemberNoticeEvent =
        moduleKey === 'loans'
          ? {
              orgId,
              title: 'Loan rules updated',
              body: "Your organisation's admins changed the loan, repayment, or late-fee rules.",
            }
          : moduleKey === 'meetings'
            ? {
                orgId,
                title: 'Meeting rules updated',
                body: "Your organisation's admins changed the meeting attendance fine rules.",
              }
            : {
                orgId,
                title: 'Organisation rules updated',
                body: "Your organisation's admins changed the rules for this feature.",
              };
      this.eventEmitter.emit(EVENT_NAMES.ORGANISATION_MEMBER_NOTICE, notice);
    }

    return result;
  }
}
