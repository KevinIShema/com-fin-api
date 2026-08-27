import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import type { OrganisationMemberNoticeEvent } from '../notifications/notification-events.listener';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PasswordService } from '../auth/password.service';
import { UserRepository } from '../auth/repositories/user.repository';
import { OrganisationRepository, type ListOrganisationsFilter } from './repositories/organisation.repository';
import { OrganisationAccessDeniedError, OrganisationNotFoundError } from './domain/organisation.errors';
import type { OrganisationListItemRecord, OrganisationRecord } from './domain/organisation.types';

export interface FoundingAdminInput {
  fullName: string;
  /** Required — org_admin is organisation staff, and staff sign in with email only. */
  email: string;
  phone?: string;
  initialPassword?: string;
}

export interface RegisterOrganisationInput {
  name: string;
  groupType: string;
  district: string;
  currency?: string;
  defaultLanguage?: string;
  initialAdmin?: FoundingAdminInput;
}

export interface RegisterOrganisationResult {
  organisation: OrganisationRecord;
  foundingAdminTemporaryPassword?: string;
}

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly organisationRepository: OrganisationRepository,
    private readonly userRepository: UserRepository,
    private readonly passwordService: PasswordService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  list(filter: ListOrganisationsFilter): Promise<{ items: OrganisationListItemRecord[]; total: number }> {
    return this.organisationRepository.list(filter);
  }

  /**
   * Dual-path access: a platform-role caller may view any organisation; an
   * ordinary org-scoped caller may only view an organisation they hold an
   * active membership in (checked against the JWT's own membership claims,
   * mirroring OrgSelectedGuard's logic — there is no tenant transaction open
   * here since this controller path uses @SkipOrgContext()).
   */
  async getForCaller(orgId: string, caller: { platformRole: string | null; memberships: { orgId: string }[] }): Promise<OrganisationRecord> {
    if (!caller.platformRole && !caller.memberships.some((m) => m.orgId === orgId)) {
      throw new OrganisationAccessDeniedError();
    }
    const org = await this.organisationRepository.findById(orgId);
    if (!org) {
      throw new OrganisationNotFoundError();
    }
    return org;
  }

  async update(
    orgId: string,
    input: Partial<{ name: string; district: string; defaultLanguage: string; termsAndConditions: string }>,
    options?: { notifyMembers?: boolean },
  ): Promise<OrganisationRecord> {
    const updated = await this.organisationRepository.update(orgId, input);

    if (options?.notifyMembers) {
      const changedTerms = input.termsAndConditions !== undefined;
      const notice: OrganisationMemberNoticeEvent = changedTerms
        ? {
            orgId,
            title: 'Terms & conditions updated',
            body: "Your organisation's admins updated the terms & conditions.",
          }
        : {
            orgId,
            title: 'Organisation settings updated',
            body: "Your organisation's admins updated its settings.",
          };
      this.eventEmitter.emit(EVENT_NAMES.ORGANISATION_MEMBER_NOTICE, notice);
    }

    return updated;
  }

  updateTenantLimits(orgId: string, input: { maxMembers?: number | null; maxMonthlyVolume?: number | null }): Promise<OrganisationRecord> {
    return this.organisationRepository.updateTenantLimits(orgId, input);
  }

  /**
   * Registers a new (pending) organisation, optionally with a founding org_admin
   * created atomically in the same operation — see plan decision #2. The
   * founding admin's User+Membership write targets a brand-new org with no
   * tenant session at all, so it goes through the platform_bypass connection.
   */
  async register(input: RegisterOrganisationInput): Promise<RegisterOrganisationResult> {
    if (!input.initialAdmin) {
      const organisation = await this.organisationRepository.create({
        name: input.name,
        groupType: input.groupType,
        district: input.district,
        currency: input.currency,
        defaultLanguage: input.defaultLanguage,
      });
      return { organisation };
    }

    const { fullName, email, phone, initialPassword } = input.initialAdmin;
    const orgAdminRole = await this.prisma.role.findUniqueOrThrow({ where: { key: 'org_admin' } });
    const orgData = { name: input.name, groupType: input.groupType, district: input.district, currency: input.currency, defaultLanguage: input.defaultLanguage };

    // An account can be staff (org_admin/treasurer/secretary) of any number of
    // organisations at once, so an email/phone that already has an account is
    // no longer a blocker — that person is simply attached as the new org's
    // founding admin instead of a new account being created for them. They
    // keep signing in with their existing credentials; no temporary password
    // is issued.
    //
    // The organisation row and the founding admin are created together in one
    // transaction (see OrganisationRepository.createWithFoundingAdmin) — this
    // used to create the organisation first and the admin afterward, so a
    // failure partway through left an orphaned pending organisation with no
    // admin behind.
    const existingUser = phone
      ? ((await this.userRepository.findByEmailOrPhone(email)) ?? (await this.userRepository.findByEmailOrPhone(phone)))
      : await this.userRepository.findByEmailOrPhone(email);

    if (existingUser) {
      const organisation = await this.organisationRepository.createWithFoundingAdmin(orgData, { existingUserId: existingUser.id }, orgAdminRole.id);
      return { organisation };
    }

    const temporaryPassword = initialPassword ?? this.passwordService.generateTemporaryPassword();
    const passwordHash = await this.passwordService.hash(temporaryPassword);

    const organisation = await this.organisationRepository.createWithFoundingAdmin(
      orgData,
      { newUser: { fullName, email, phone: phone ?? null, passwordHash } },
      orgAdminRole.id,
    );

    return {
      organisation,
      foundingAdminTemporaryPassword: initialPassword ? undefined : temporaryPassword,
    };
  }
}
