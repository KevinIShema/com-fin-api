import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { randomInt } from 'node:crypto';
import { EVENT_NAMES } from '../../common/events/event-names.constants';
import type { OrganisationMemberNoticeEvent } from '../notifications/notification-events.listener';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { AppConfig } from '../../config/configuration';
import { MailService } from '../../common/mail/mail.service';
import { PasswordService } from '../auth/password.service';
import { UserRepository } from '../auth/repositories/user.repository';
import { OrganisationRepository, type ListOrganisationsFilter } from './repositories/organisation.repository';
import { OrganisationAccessDeniedError, OrganisationNotFoundError } from './domain/organisation.errors';
import type { OrganisationListItemRecord, OrganisationRecord } from './domain/organisation.types';
import { OrganisationModuleRepository } from './repositories/organisation-module.repository';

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
  inviteLink?: string;
  invitationEmail?: {
    sent: boolean;
    error?: string;
  };
}

@Injectable()
export class OrganisationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<AppConfig, true>,
    private readonly organisationRepository: OrganisationRepository,
    private readonly moduleRepository: OrganisationModuleRepository,
    private readonly userRepository: UserRepository,
    private readonly passwordService: PasswordService,
    private readonly mailService: MailService,
    private readonly eventEmitter: EventEmitter2,
  ) {}

  list(filter: ListOrganisationsFilter): Promise<{ items: OrganisationListItemRecord[]; total: number }> {
    return this.organisationRepository.list(filter);
  }

  /**
   * Dual-path access: a platform-role caller may view any organisation; an
   * ordinary org-scoped caller may only view an organisation they hold an
   * active membership or staff assignment in (checked against the JWT's own
   * claims, mirroring OrgSelectedGuard's logic — there is no tenant transaction
   * open here since this controller path uses @SkipOrgContext()).
   */
  async getForCaller(
    orgId: string,
    caller: { platformRole: string | null; memberships: { orgId: string }[]; staffOrgs?: { orgId: string }[] },
  ): Promise<OrganisationRecord> {
    if (!this.callerCanAccessOrg(orgId, caller)) {
      throw new OrganisationAccessDeniedError();
    }
    const org = await this.organisationRepository.findById(orgId);
    if (!org) {
      throw new OrganisationNotFoundError();
    }
    return org;
  }

  async listModulesForCaller(
    orgId: string,
    caller: { platformRole: string | null; memberships: { orgId: string }[]; staffOrgs?: { orgId: string }[] },
  ) {
    if (!this.callerCanAccessOrg(orgId, caller)) {
      throw new OrganisationAccessDeniedError();
    }
    if (caller.platformRole) {
      return this.moduleRepository.listForOrgAsPlatform(orgId);
    }
    return this.moduleRepository.listForOrgScoped(orgId);
  }

  private callerCanAccessOrg(
    orgId: string,
    caller: { platformRole: string | null; memberships: { orgId: string }[]; staffOrgs?: { orgId: string }[] },
  ): boolean {
    if (caller.platformRole) return true;
    if (caller.memberships.some((m) => m.orgId === orgId)) return true;
    return caller.staffOrgs?.some((s) => s.orgId === orgId) ?? false;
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
   * created atomically in the same operation. An invitation email with a direct
   * activation/set-password link is automatically sent to the founding admin's email.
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

    const createdUser = await this.userRepository.findByEmailOrPhone(email);
    let inviteLink: string | undefined;
    let invitationEmail: { sent: boolean; error?: string } | undefined;

    if (createdUser) {
      const code = String(randomInt(100_000, 1_000_000));
      const codeHash = await this.passwordService.hash(code);
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000); // 7 days

      await this.prisma.verificationCode.create({
        data: {
          userId: createdUser.id,
          purpose: 'password_reset',
          codeHash,
          expiresAt,
        },
      });

      const adminPortalUrl = this.config.get('adminPortalUrl', { infer: true });
      inviteLink = `${adminPortalUrl}/set-password?email=${encodeURIComponent(email)}&code=${encodeURIComponent(code)}`;

      const mailResult = await this.mailService.sendOrgAdminInvitation({
        email,
        adminFullName: fullName,
        orgName: input.name,
        inviteLink,
        code,
        preferredLanguage: input.defaultLanguage ?? 'en',
      });

      invitationEmail = {
        sent: mailResult.success,
        error: mailResult.error,
      };
    }

    return {
      organisation,
      foundingAdminTemporaryPassword: initialPassword ? undefined : temporaryPassword,
      inviteLink,
      invitationEmail,
    };
  }
}
