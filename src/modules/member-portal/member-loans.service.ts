import { Injectable } from '@nestjs/common';
import { bigintToSafeNumber } from '../../common/money/bigint-number';
import type { TenantRequestContext } from '../../common/auth/jwt-payload.interface';
import { AccountService } from '../ledger/account.service';
import { LoanApplicationRepository } from '../loan-applications/repositories/loan-application.repository';
import {
  LoanApplicationsService,
  type LoanApplicationDetailView,
  type LoanEligibilityView,
} from '../loan-applications/loan-applications.service';
import { ObligationRepository } from '../obligations/repositories/obligation.repository';
import type { ObligationView } from '../obligations/obligations.service';
import { ObligationsService } from '../obligations/obligations.service';

export interface MemberLoanSummaryView {
  hasActiveLoan: boolean;
  loanApplicationId: string | null;
  /** The member's most recent application still awaiting a staff decision, if any. Distinct from loanApplicationId (which only ever names an approved/active loan). */
  pendingApplicationId: string | null;
  principal: number;
  outstandingBalance: number;
  interestRate: number | null;
  termMonths: number | null;
  nextInstallment: ObligationView | null;
  openInstallmentsCount: number;
  openFinesCount: number;
  openFinesTotal: number;
}

@Injectable()
export class MemberLoansService {
  constructor(
    private readonly loanRepository: LoanApplicationRepository,
    private readonly loanApplicationsService: LoanApplicationsService,
    private readonly obligationRepository: ObligationRepository,
    private readonly obligationsService: ObligationsService,
    private readonly accountService: AccountService,
  ) {}

  async getSummary(orgId: string, membershipId: string): Promise<MemberLoanSummaryView> {
    const [approvedApps, loanAccount, openObligations] = await Promise.all([
      this.loanRepository.list(orgId, { membershipId, page: 1, pageSize: 10 }),
      this.accountService.ensureMemberLoanAccount(orgId, membershipId),
      this.obligationRepository.list(orgId, {
        membershipId,
        status: ['pending', 'overdue'],
        page: 1,
        pageSize: 100,
      }),
    ]);

    // 'approved' = live loan in single-approver orgs; 'disbursed' = same in
    // committee-voting orgs (where approval and disbursement are separate).
    const activeLoan = approvedApps.items.find((app) => app.status === 'approved' || app.status === 'disbursed') ?? null;
    // 'under_review' = a committee vote is in progress.
    const pendingApp =
      approvedApps.items.find((app) => app.status === 'pending' || app.status === 'under_review') ?? null;
    const outstandingBalance = bigintToSafeNumber(await this.accountService.getBalance(orgId, loanAccount.id));

    const installments = openObligations.items.filter((o) => o.obligationType === 'loan_installment');
    const fines = openObligations.items.filter((o) => o.obligationType === 'meeting_fine');
    const nextInstallmentRow = installments.sort((a, b) => {
      const aTime = a.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
      const bTime = b.dueDate?.getTime() ?? Number.MAX_SAFE_INTEGER;
      return aTime - bTime;
    })[0];

    return {
      hasActiveLoan: outstandingBalance > 0,
      loanApplicationId: activeLoan?.id ?? null,
      pendingApplicationId: pendingApp?.id ?? null,
      principal: activeLoan ? bigintToSafeNumber(activeLoan.requestedAmount) : 0,
      outstandingBalance,
      interestRate: activeLoan?.interestRate ?? null,
      termMonths: activeLoan?.termMonths ?? null,
      nextInstallment: nextInstallmentRow ? this.obligationsService.toView(nextInstallmentRow) : null,
      openInstallmentsCount: installments.length,
      openFinesCount: fines.length,
      openFinesTotal: fines.reduce((sum, row) => sum + bigintToSafeNumber(row.amount), 0),
    };
  }

  async getEligibility(orgId: string, membershipId: string): Promise<LoanEligibilityView> {
    return this.loanApplicationsService.getEligibility(orgId, membershipId);
  }

  async getSchedule(orgId: string, membershipId: string): Promise<ObligationView[]> {
    const { items } = await this.obligationRepository.list(orgId, {
      membershipId,
      page: 1,
      pageSize: 100,
    });
    return items
      .filter((row) => row.obligationType === 'loan_installment')
      .map((row) => this.obligationsService.toView(row));
  }

  async listObligations(orgId: string, membershipId: string, status?: 'pending' | 'overdue' | 'paid' | 'waived') {
    const { items, total } = await this.obligationsService.list(
      orgId,
      { userId: '', membershipId, roleKey: 'member' },
      { membershipId, page: 1, pageSize: 50, status },
    );
    return { items, total };
  }

  async getApplication(
    orgId: string,
    tenant: TenantRequestContext,
    userId: string,
    id: string,
  ): Promise<LoanApplicationDetailView> {
    return this.loanApplicationsService.get(orgId, this.callerOf(tenant, userId), id);
  }

  /**
   * Append a member comment, then return the full application (including the
   * comment thread) so the member app can keep the conversation without a
   * second GET that can race or 404.
   */
  async addComment(
    orgId: string,
    tenant: TenantRequestContext,
    userId: string,
    id: string,
    body: string,
  ): Promise<LoanApplicationDetailView> {
    await this.loanApplicationsService.addComment(orgId, this.callerOf(tenant, userId), id, body);
    return this.getApplication(orgId, tenant, userId, id);
  }

  private callerOf(tenant: TenantRequestContext, userId: string) {
    return { userId, membershipId: tenant.membershipId, roleKey: tenant.roleKey };
  }
}
