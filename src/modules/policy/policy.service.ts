import { Injectable } from '@nestjs/common';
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

  async updateModuleConfig(orgId: string, moduleKey: string, config: Record<string, unknown>) {
    return this.moduleRepository.updateConfig(orgId, moduleKey, config);
  }
}
