import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { TenantContextService } from '../tenancy/tenant-context.service';
import { PlatformBypassPrismaService } from '../prisma/platform-bypass-prisma.service';
import { AuditHashChainService } from './audit-hash-chain.service';

export interface AuditEntryInput {
  actorUserId: string | null;
  action: string;
  subjectType: string;
  subjectId: string;
  metadata?: Record<string, unknown> | null;
}

type Queryable = Pick<Prisma.TransactionClient, 'auditLog'> & {
  $executeRaw: Prisma.TransactionClient['$executeRaw'];
};



/**
 * The only writer of `audit_log` rows. Two paths, both append-only and
 * hash-chained, but on separate PER-CHAIN sequences (see schema.prisma AuditLog
 * comment for why the chain can't be global under RLS):
 *  - writeTenantScoped(): org_id = the request's org, written on the SAME
 *    transactional client as the rest of the request (TenantContextService) so the
 *    audit row is atomic with whatever it's recording — it commits or rolls back
 *    together with the mutation it describes.
 *  - writePlatformScoped(): org_id = NULL, written via the platform_bypass
 *    connection. Used only for platform-layer actions with no tenant request
 *    context at all (e.g. granting platform staff access).
 *  - writeAsPlatformIntoOrgChain(): org_id = a specific org, written via the
 *    platform_bypass connection on behalf of a verified platform-role caller
 *    acting ON that org (approve/reject/suspend/reactivate/archive, module
 *    toggles) when there is no tenant session to write through (the org may not
 *    even be active yet). Deliberately joins that ORG'S OWN chain rather than the
 *    null-org platform chain, so its audit history reflects everything that
 *    happened to it regardless of who initiated it. Safe under concurrency: the
 *    advisory-lock key is already `hashtext(orgId)`, which serializes correctly
 *    across both the app role and platform_bypass writing to the same org.
 */
@Injectable()
export class AuditLogRepository {
  constructor(
    private readonly tenantContext: TenantContextService,
    private readonly platformBypass: PlatformBypassPrismaService,
    private readonly hashChain: AuditHashChainService,
  ) {}

  async writeTenantScoped(orgId: string, entry: AuditEntryInput): Promise<void> {
    const tx = this.tenantContext.getClient();
    await this.appendToChain(tx, orgId, entry);
  }

  async writePlatformScoped(entry: AuditEntryInput): Promise<void> {
    await this.platformBypass.$transaction(async (tx) => {
      await this.appendToChain(tx, null, entry);
    });
  }

  async writeAsPlatformIntoOrgChain(orgId: string, entry: AuditEntryInput): Promise<void> {
    await this.platformBypass.$transaction(async (tx) => {
      await this.appendToChain(tx, orgId, entry);
    });
  }

  private async appendToChain(tx: Queryable, orgId: string | null, entry: AuditEntryInput): Promise<void> {
    // Serializes concurrent writers of the SAME chain (same org, or the platform
    // chain) so "read latest hash, then insert" is atomic w.r.t. other writers.
    // Advisory locks are server-wide regardless of which role/connection holds
    // them, so this correctly serializes across the app role and platform_bypass.
    await tx.$executeRaw`SELECT pg_advisory_xact_lock(872347, hashtext(coalesce(${orgId}::text, 'platform_chain')))`;

    const latest = await tx.auditLog.findFirst({
      where: { orgId },
      orderBy: { chainSeq: 'desc' },
      select: { hash: true },
    });
    const prevHash = latest?.hash ?? null;
    const occurredAt = new Date();

    const hash = this.hashChain.computeHash(prevHash, {
      action: entry.action,
      subjectType: entry.subjectType,
      subjectId: entry.subjectId,
      orgId,
      actorUserId: entry.actorUserId,
      metadata: entry.metadata ?? null,
      occurredAt: occurredAt.toISOString(),
    });

    await tx.auditLog.create({
      data: {
        orgId,
        actorUserId: entry.actorUserId,
        action: entry.action,
        subjectType: entry.subjectType,
        subjectId: entry.subjectId,
        metadata: (entry.metadata ?? undefined) as Prisma.InputJsonValue,
        occurredAt,
        prevHash,
        hash,
      },
    });
  }
}
