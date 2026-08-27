import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { LoanApplicationVoteRecord, VoteDecision } from '../domain/loan-application.types';

export interface VoteTally {
  approvals: number;
  rejections: number;
  total: number;
}

@Injectable()
export class LoanApplicationVoteRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  /** One live vote per voter — re-voting overwrites decision + note. */
  async upsert(
    orgId: string,
    applicationId: string,
    voterUserId: string,
    decision: VoteDecision,
    note: string | null,
  ): Promise<LoanApplicationVoteRecord> {
    const tx = this.tenantContext.getClient();
    const row = await tx.loanApplicationVote.upsert({
      where: { applicationId_voterUserId: { applicationId, voterUserId } },
      create: { orgId, applicationId, voterUserId, decision, note },
      update: { decision, note },
    });
    return this.toRecord(row);
  }

  async listForApplication(orgId: string, applicationId: string): Promise<LoanApplicationVoteRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.loanApplicationVote.findMany({
      where: { orgId, applicationId },
      orderBy: { createdAt: 'asc' },
    });
    return rows.map(this.toRecord);
  }

  async tally(orgId: string, applicationId: string): Promise<VoteTally> {
    const votes = await this.listForApplication(orgId, applicationId);
    return {
      approvals: votes.filter((v) => v.decision === 'approve').length,
      rejections: votes.filter((v) => v.decision === 'reject').length,
      total: votes.length,
    };
  }

  private toRecord(row: {
    id: string;
    orgId: string;
    applicationId: string;
    voterUserId: string;
    decision: string;
    note: string | null;
    createdAt: Date;
    updatedAt: Date;
  }): LoanApplicationVoteRecord {
    return {
      id: row.id,
      orgId: row.orgId,
      applicationId: row.applicationId,
      voterUserId: row.voterUserId,
      decision: row.decision as VoteDecision,
      note: row.note,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }
}
