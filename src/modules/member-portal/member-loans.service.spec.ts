import { mock, MockProxy } from 'jest-mock-extended';
import { MemberLoansService } from './member-loans.service';
import { LoanApplicationRepository } from '../loan-applications/repositories/loan-application.repository';
import { LoanApplicationsService } from '../loan-applications/loan-applications.service';
import { ObligationRepository } from '../obligations/repositories/obligation.repository';
import { ObligationsService } from '../obligations/obligations.service';
import { AccountService } from '../ledger/account.service';
import type { LoanApplicationRecord } from '../loan-applications/domain/loan-application.types';
import type { AccountRecord } from '../ledger/domain/ledger.types';

describe('MemberLoansService', () => {
  let loanRepository: MockProxy<LoanApplicationRepository>;
  let loanApplicationsService: MockProxy<LoanApplicationsService>;
  let obligationRepository: MockProxy<ObligationRepository>;
  let obligationsService: MockProxy<ObligationsService>;
  let accountService: MockProxy<AccountService>;
  let service: MemberLoansService;

  const orgId = 'org-1';
  const membershipId = 'membership-1';

  const loanAccount: AccountRecord = {
    id: 'acct-loan',
    accountNumber: '2012345671',
    orgId,
    ownerMembershipId: membershipId,
    accountType: 'member_loan',
    normalBalanceSide: 'debit',
    currency: 'RWF',
    status: 'active',
  };

  function application(overrides: Partial<LoanApplicationRecord>): LoanApplicationRecord {
    return {
      id: 'loan-1',
      orgId,
      membershipId,
      requestedAmount: 50000n,
      purpose: 'x',
      interestRate: null,
      termMonths: null,
      status: 'pending',
      decisionReason: null,
      reviewedByUserId: null,
      reviewedAt: null,
      requiredApprovals: null,
      eligibleVoterCount: null,
      resultingTransactionId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...overrides,
    };
  }

  beforeEach(() => {
    loanRepository = mock<LoanApplicationRepository>();
    loanApplicationsService = mock<LoanApplicationsService>();
    obligationRepository = mock<ObligationRepository>();
    obligationsService = mock<ObligationsService>();
    accountService = mock<AccountService>();
    accountService.ensureMemberLoanAccount.mockResolvedValue(loanAccount);
    accountService.getBalance.mockResolvedValue(0n);
    obligationRepository.list.mockResolvedValue({ items: [], total: 0 });
    service = new MemberLoansService(loanRepository, loanApplicationsService, obligationRepository, obligationsService, accountService);
  });

  describe('getSummary', () => {
    it('sets pendingApplicationId from the most recent pending application', async () => {
      loanRepository.list.mockResolvedValue({
        items: [application({ id: 'loan-2', status: 'pending' })],
        total: 1,
      });

      const result = await service.getSummary(orgId, membershipId);

      expect(result.pendingApplicationId).toBe('loan-2');
      expect(result.loanApplicationId).toBeNull();
    });

    it('leaves pendingApplicationId null when there is no pending application', async () => {
      loanRepository.list.mockResolvedValue({
        items: [application({ id: 'loan-3', status: 'approved' })],
        total: 1,
      });

      const result = await service.getSummary(orgId, membershipId);

      expect(result.pendingApplicationId).toBeNull();
      expect(result.loanApplicationId).toBe('loan-3');
    });
  });

  describe('getEligibility', () => {
    it('delegates to LoanApplicationsService.getEligibility', async () => {
      loanApplicationsService.getEligibility.mockResolvedValue({ signals: [], maxRecommendedAmount: null });

      const result = await service.getEligibility(orgId, membershipId);

      expect(loanApplicationsService.getEligibility).toHaveBeenCalledWith(orgId, membershipId);
      expect(result).toEqual({ signals: [], maxRecommendedAmount: null });
    });
  });

  describe('loan application conversation', () => {
    const tenant = { orgId, membershipId, roleKey: 'member' };
    const userId = 'user-1';
    const detail = {
      id: 'loan-1',
      comments: [{ id: 'c1', authorUserId: userId, body: 'please review', createdAt: new Date() }],
    };

    it('loads the member\'s own application including the comment thread', async () => {
      loanApplicationsService.get.mockResolvedValue(detail as never);

      const result = await service.getApplication(orgId, tenant, userId, 'loan-1');

      expect(loanApplicationsService.get).toHaveBeenCalledWith(orgId, { userId, membershipId, roleKey: 'member' }, 'loan-1');
      expect(result.comments).toHaveLength(1);
    });

    it('appends a comment then returns the full thread', async () => {
      loanApplicationsService.addComment.mockResolvedValue({ id: 'c2' } as never);
      loanApplicationsService.get.mockResolvedValue({
        ...detail,
        comments: [...detail.comments, { id: 'c2', authorUserId: userId, body: 'following up', createdAt: new Date() }],
      } as never);

      const result = await service.addComment(orgId, tenant, userId, 'loan-1', 'following up');

      expect(loanApplicationsService.addComment).toHaveBeenCalledWith(
        orgId,
        { userId, membershipId, roleKey: 'member' },
        'loan-1',
        'following up',
      );
      expect(result.comments.map((c) => c.body)).toEqual(['please review', 'following up']);
    });
  });
});
