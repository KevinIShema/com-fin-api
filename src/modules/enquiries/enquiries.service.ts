import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../common/tenancy/tenant-context.service';
import { PlatformBypassPrismaService } from '../../common/prisma/platform-bypass-prisma.service';
import { AuditLogRepository } from '../../common/audit/audit-log.repository';
import { EnquiryRepository, type ListEnquiriesFilter } from './repositories/enquiry.repository';
import { EnquiryNotFoundError } from './domain/enquiry.errors';
import type { EnquiryListItemRecord, EnquiryRecord, EnquiryStatus } from './domain/enquiry.types';

@Injectable()
export class EnquiriesService {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly platformBypass: PlatformBypassPrismaService,
    private readonly enquiryRepository: EnquiryRepository,
    private readonly auditLogRepository: AuditLogRepository,
  ) {}

  // --- Org-side (tenant session) ---

  // Audit writes for these two are handled declaratively by @Audited() on the
  // controller (a tenant session is present, matching PendingContributionsService's
  // convention) — only the platform-side methods below write audit entries
  // explicitly, since those need writeAsPlatformIntoOrgChain(), which @Audited
  // can't express (see AuditInterceptor: it only ever picks writeTenantScoped or
  // the null-org writePlatformScoped, never "this org's chain with no session").
  createForOrg(orgId: string, submittedByUserId: string, input: { subject: string; message: string }): Promise<EnquiryRecord> {
    const tx = this.tenantContext.getClient();
    return this.enquiryRepository.create(tx, { orgId, submittedByUserId, ...input });
  }

  listForOrg(orgId: string, filter: Omit<ListEnquiriesFilter, 'orgId'>): Promise<{ items: EnquiryListItemRecord[]; total: number }> {
    const tx = this.tenantContext.getClient();
    return this.enquiryRepository.list(tx, { ...filter, orgId });
  }

  async getForOrg(orgId: string, id: string): Promise<EnquiryRecord> {
    const tx = this.tenantContext.getClient();
    const record = await this.enquiryRepository.findById(tx, id, orgId);
    if (!record) throw new EnquiryNotFoundError();
    return record;
  }

  async replyAsOrg(orgId: string, id: string, authorUserId: string, message: string): Promise<EnquiryRecord> {
    const tx = this.tenantContext.getClient();
    const existing = await this.enquiryRepository.findById(tx, id, orgId);
    if (!existing) throw new EnquiryNotFoundError();
    return this.enquiryRepository.addReply(tx, { orgId, enquiryId: id, authorUserId, isStaffReply: false, message });
  }

  // --- Platform-side (cross-org) ---

  listForPlatform(filter: ListEnquiriesFilter): Promise<{ items: EnquiryListItemRecord[]; total: number }> {
    return this.enquiryRepository.list(this.platformBypass, filter);
  }

  async getForPlatform(id: string): Promise<EnquiryRecord> {
    const record = await this.enquiryRepository.findById(this.platformBypass, id);
    if (!record) throw new EnquiryNotFoundError();
    return record;
  }

  async replyAsStaff(id: string, staffUserId: string, message: string): Promise<EnquiryRecord> {
    const existing = await this.enquiryRepository.findById(this.platformBypass, id);
    if (!existing) throw new EnquiryNotFoundError();
    const record = await this.enquiryRepository.addReply(this.platformBypass, {
      orgId: existing.orgId,
      enquiryId: id,
      authorUserId: staffUserId,
      isStaffReply: true,
      message,
    });
    await this.auditLogRepository.writeAsPlatformIntoOrgChain(existing.orgId, {
      actorUserId: staffUserId,
      action: 'enquiry.replied',
      subjectType: 'Enquiry',
      subjectId: id,
      metadata: null,
    });
    return record;
  }

  async updateStatus(id: string, staffUserId: string, status: EnquiryStatus): Promise<EnquiryRecord> {
    const existing = await this.enquiryRepository.findById(this.platformBypass, id);
    if (!existing) throw new EnquiryNotFoundError();
    const record = await this.enquiryRepository.updateStatus(this.platformBypass, id, status);
    await this.auditLogRepository.writeAsPlatformIntoOrgChain(existing.orgId, {
      actorUserId: staffUserId,
      action: status === 'resolved' ? 'enquiry.resolved' : 'enquiry.reopened',
      subjectType: 'Enquiry',
      subjectId: id,
      metadata: null,
    });
    return record;
  }
}
