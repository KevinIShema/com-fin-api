import { Injectable } from '@nestjs/common';
import { TenantContextService } from '../../../common/tenancy/tenant-context.service';
import type { LoanApplicationCommentRecord } from '../domain/loan-application.types';

@Injectable()
export class LoanApplicationCommentRepository {
  constructor(private readonly tenantContext: TenantContextService) {}

  async listForApplication(orgId: string, loanApplicationId: string): Promise<LoanApplicationCommentRecord[]> {
    const tx = this.tenantContext.getClient();
    const rows = await tx.loanApplicationComment.findMany({
      where: { orgId, loanApplicationId },
      orderBy: { createdAt: 'asc' },
    });
    return rows;
  }

  async create(orgId: string, loanApplicationId: string, authorUserId: string, body: string): Promise<LoanApplicationCommentRecord> {
    const tx = this.tenantContext.getClient();
    return tx.loanApplicationComment.create({
      data: { orgId, loanApplicationId, authorUserId, body },
    });
  }
}
