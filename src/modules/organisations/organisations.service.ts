import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { PlatformBypassPrismaService } from '../../common/prisma/platform-bypass-prisma.service';
import { PasswordService } from '../auth/password.service';
import { UserRepository } from '../auth/repositories/user.repository';
import { OrganisationRepository, type ListOrganisationsFilter } from './repositories/organisation.repository';
import { FoundingAdminAlreadyExistsError, OrganisationAccessDeniedError, OrganisationNotFoundError } from './domain/organisation.errors';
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
    private readonly platformBypass: PlatformBypassPrismaService,
    private readonly organisationRepository: OrganisationRepository,
    private readonly userRepository: UserRepository,
    private readonly passwordService: PasswordService,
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

  update(
    orgId: string,
    input: Partial<{ name: string; district: string; defaultLanguage: string; termsAndConditions: string }>,
  ): Promise<OrganisationRecord> {
    return this.organisationRepository.update(orgId, input);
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
    const organisation = await this.organisationRepository.create({
      name: input.name,
      groupType: input.groupType,
      district: input.district,
      currency: input.currency,
      defaultLanguage: input.defaultLanguage,
    });

    if (!input.initialAdmin) {
      return { organisation };
    }

    const { fullName, email, phone, initialPassword } = input.initialAdmin;
    if (await this.userRepository.findByEmailOrPhone(email)) {
      throw new FoundingAdminAlreadyExistsError();
    }
    if (phone && (await this.userRepository.findByEmailOrPhone(phone))) {
      throw new FoundingAdminAlreadyExistsError();
    }

    const temporaryPassword = initialPassword ?? this.passwordService.generateTemporaryPassword();
    const passwordHash = await this.passwordService.hash(temporaryPassword);
    const orgAdminRole = await this.prisma.role.findUniqueOrThrow({ where: { key: 'org_admin' } });

    // org_admin is organisation STAFF — organisation_staff, not membership. A
    // brand-new user can never already hold a staff assignment elsewhere (the
    // identifier-collision checks above already ruled out an existing account),
    // so no additional uniqueness check is needed here.
    await this.platformBypass.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: { fullName, email, phone: phone ?? null, passwordHash },
      });
      await tx.organisationStaff.create({
        data: { orgId: organisation.id, userId: user.id, roleId: orgAdminRole.id },
      });
    });

    return {
      organisation,
      foundingAdminTemporaryPassword: initialPassword ? undefined : temporaryPassword,
    };
  }
}
