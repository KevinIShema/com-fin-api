import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { PlatformBypassPrismaService } from '../../../common/prisma/platform-bypass-prisma.service';
import { generateMemberCode } from '../../../common/identity/member-code';
import {
  DEFAULT_ORG_MODULE_KEYS,
  type OrganisationListItemRecord,
  type OrganisationRecord,
  type OrganisationStatus,
} from '../domain/organisation.types';

export interface ListOrganisationsFilter {
  status?: OrganisationStatus;
  groupType?: string;
  district?: string;
  q?: string;
  page: number;
  pageSize: number;
}

/**
 * `organisation` carries no RLS (platform layer — see schema.prisma), so reads
 * and writes on the org row itself use the plain app-role PrismaService. Member
 * counts require aggregating the RLS'd `membership` table across every org in a
 * single list page, which needs the platform_bypass connection (see
 * PlatformBypassPrismaService's doc comment) — this repository is one of its
 * documented legitimate consumers.
 */
@Injectable()
export class OrganisationRepository {
  constructor(
    private readonly prisma: PrismaService,
    private readonly platformBypass: PlatformBypassPrismaService,
  ) {}

  async list(filter: ListOrganisationsFilter): Promise<{ items: OrganisationListItemRecord[]; total: number }> {
    const where = {
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.groupType ? { groupType: filter.groupType } : {}),
      ...(filter.district ? { district: filter.district } : {}),
      ...(filter.q ? { name: { contains: filter.q, mode: 'insensitive' as const } } : {}),
    };

    const [rows, total] = await Promise.all([
      this.prisma.organisation.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        skip: (filter.page - 1) * filter.pageSize,
        take: filter.pageSize,
      }),
      this.prisma.organisation.count({ where }),
    ]);

    const counts = await this.platformBypass.membership.groupBy({
      by: ['orgId'],
      where: { orgId: { in: rows.map((r) => r.id) }, status: 'active' },
      _count: { _all: true },
    });
    const countByOrgId = new Map(counts.map((c) => [c.orgId, c._count._all]));

    return {
      items: rows.map((row) => ({ ...this.toRecord(row), memberCount: countByOrgId.get(row.id) ?? 0 })),
      total,
    };
  }

  async findById(orgId: string): Promise<OrganisationRecord | null> {
    const row = await this.prisma.organisation.findUnique({ where: { id: orgId } });
    return row ? this.toRecord(row) : null;
  }

  async create(input: {
    name: string;
    groupType: string;
    district: string;
    currency?: string;
    defaultLanguage?: string;
  }): Promise<OrganisationRecord> {
    // organisation_module is FORCE RLS'd — a nested create through the app-role
    // connection would be rejected because app.current_org_id is not set yet
    // (the org does not exist until this insert returns). platform_bypass
    // (BYPASSRLS) is the same path seed.ts uses for this table.
    return this.platformBypass.$transaction(async (tx) => {
      const row = await tx.organisation.create({
        data: {
          name: input.name,
          groupType: input.groupType,
          district: input.district,
          currency: input.currency ?? 'RWF',
          defaultLanguage: input.defaultLanguage ?? 'rw',
          status: 'pending',
        },
      });
      await tx.organisationModule.createMany({
        data: DEFAULT_ORG_MODULE_KEYS.map((moduleKey) => ({
          orgId: row.id,
          moduleKey,
          enabled: true,
          enabledAt: new Date(),
        })),
      });
      return this.toRecord(row);
    });
  }

  /**
   * Creates the organisation and its founding org_admin (User + OrganisationStaff)
   * as a single platform_bypass transaction, so a failure partway through never
   * leaves an orphaned pending organisation with no admin behind. The admin is
   * either a brand-new account (`newUser`) or an existing one being attached as
   * staff of this new org (`existingUserId`) — an account can be staff of any
   * number of organisations at once, so attaching an existing user never
   * collides with whatever else they're already staff of.
   */
  async createWithFoundingAdmin(
    orgInput: { name: string; groupType: string; district: string; currency?: string; defaultLanguage?: string },
    admin: { existingUserId: string } | { newUser: { fullName: string; email: string; phone: string | null; passwordHash: string } },
    orgAdminRoleId: string,
  ): Promise<OrganisationRecord> {
    return this.platformBypass.$transaction(async (tx) => {
      const row = await tx.organisation.create({
        data: {
          name: orgInput.name,
          groupType: orgInput.groupType,
          district: orgInput.district,
          currency: orgInput.currency ?? 'RWF',
          defaultLanguage: orgInput.defaultLanguage ?? 'rw',
          status: 'pending',
        },
      });
      await tx.organisationModule.createMany({
        data: DEFAULT_ORG_MODULE_KEYS.map((moduleKey) => ({
          orgId: row.id,
          moduleKey,
          enabled: true,
          enabledAt: new Date(),
        })),
      });
      const userId =
        'existingUserId' in admin
          ? admin.existingUserId
          : (
              await tx.user.create({
                data: {
                  memberCode: generateMemberCode(),
                  fullName: admin.newUser.fullName,
                  email: admin.newUser.email,
                  phone: admin.newUser.phone,
                  passwordHash: admin.newUser.passwordHash,
                },
              })
            ).id;
      await tx.organisationStaff.create({
        data: { orgId: row.id, userId, roleId: orgAdminRoleId },
      });
      return this.toRecord(row);
    });
  }

  async update(
    orgId: string,
    input: Partial<{ name: string; district: string; defaultLanguage: string; termsAndConditions: string }>,
  ): Promise<OrganisationRecord> {
    const row = await this.prisma.organisation.update({ where: { id: orgId }, data: input });
    return this.toRecord(row);
  }

  async updateStatus(orgId: string, status: OrganisationStatus): Promise<OrganisationRecord> {
    const row = await this.prisma.organisation.update({ where: { id: orgId }, data: { status } });
    return this.toRecord(row);
  }

  /** Platform-staff-only — see OrganisationsController.updateTenantLimits(). */
  async updateTenantLimits(orgId: string, input: { maxMembers?: number | null; maxMonthlyVolume?: number | null }): Promise<OrganisationRecord> {
    const row = await this.prisma.organisation.update({
      where: { id: orgId },
      data: {
        ...(input.maxMembers !== undefined ? { maxMembers: input.maxMembers } : {}),
        ...(input.maxMonthlyVolume !== undefined ? { maxMonthlyVolume: input.maxMonthlyVolume } : {}),
      },
    });
    return this.toRecord(row);
  }

  private toRecord(row: {
    id: string;
    name: string;
    groupType: string;
    district: string;
    currency: string;
    defaultLanguage: string;
    status: string;
    termsAndConditions: string | null;
    maxMembers: number | null;
    maxMonthlyVolume: number | null;
    createdAt: Date;
    updatedAt: Date;
  }): OrganisationRecord {
    return {
      id: row.id,
      name: row.name,
      groupType: row.groupType,
      district: row.district,
      currency: row.currency,
      defaultLanguage: row.defaultLanguage,
      status: row.status as OrganisationStatus,
      termsAndConditions: row.termsAndConditions,
      maxMembers: row.maxMembers,
      maxMonthlyVolume: row.maxMonthlyVolume,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
