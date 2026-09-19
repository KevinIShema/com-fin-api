import { mock, MockProxy } from 'jest-mock-extended';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LoanApplicationsService } from './loan-applications.service';
import { LoanApplicationRepository } from './repositories/loan-application.repository';
import { LoanApplicationCommentRepository } from './repositories/loan-application-comment.repository';
import { LoanApplicationVoteRepository } from './repositories/loan-application-vote.repository';
import { AccountService } from '../ledger/account.service';
import { LedgerService } from '../ledger/ledger.service';
import { ObligationsService } from '../obligations/obligations.service';
import { PolicyService } from '../policy/policy.service';
import type { LoansModulePolicy } from '../policy/domain/policy.types';
import {
  LoanApplicationNotFoundError,
  InsufficientOrgFundsError,
  LoanApplicationNotPendingError,
  LoanNotAwaitingDisbursementError,
  LoanVotingNotEnabledError,
  MemberAlreadyHasOutstandingLoanError,
  StaffCannotSubmitLoanApplicationError,
} from './domain/loan-application.errors';
import type { LoanApplicationRecord } from './domain/loan-application.types';
import type { AccountRecord, PostedTransaction } from '../ledger/domain/ledger.types';

const defaultLoansPolicy: LoansModulePolicy = {
  profitModel: 'flat_total',
  defaultInterestRate: 0.05,
  defaultTermMonths: 12,
  approval: { mode: 'single', threshold: 2, allowOverdraft: false, expiresAfterDays: 14 },
  schedule: { frequency: 'monthly', graceDays: 7 },
  enforcement: { collectionMode: 'assess_auto_collect_manual', overdueActions: [] },
  eligibility: {
    rules: [
      { type: 'min_membership_duration', minDays: 90 },
      { type: 'min_savings_balance', minBalance: 5000 },
      { type: 'max_loan_multiple_of_savings', multiple: 3 },
    ],
  },
};

describe('LoanApplicationsService', () => {
  let repository: MockProxy<LoanApplicationRepository>;
  let commentRepository: MockProxy<LoanApplicationCommentRepository>;
  let voteRepository: MockProxy<LoanApplicationVoteRepository>;
  let accountService: MockProxy<AccountService>;
  let ledgerService: MockProxy<LedgerService>;
  let obligationsService: MockProxy<ObligationsService>;
  let policyService: MockProxy<PolicyService>;
  let eventEmitter: MockProxy<EventEmitter2>;
  let service: LoanApplicationsService;

  const orgId = 'org-1';
  const treasurer = { userId: 'user-treasurer', membershipId: 'staff-1', roleKey: 'treasurer' };
  const orgAdmin = { userId: 'user-admin', membershipId: 'staff-2', roleKey: 'org_admin' };
  const member = { userId: 'user-member', membershipId: 'membership-1', roleKey: 'member' };

  const pendingApplication: LoanApplicationRecord = {
    id: 'loan-1',
    orgId,
    membershipId: 'membership-1',
    requestedAmount: 50000n,
    purpose: 'School fees',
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
  };

  const loanAccount: AccountRecord = {
    id: 'acct-loan',
    accountNumber: '2012345671',
    orgId,
    ownerMembershipId: 'membership-1',
    accountType: 'member_loan',
    normalBalanceSide: 'debit',
    currency: 'RWF',
    status: 'active',
  };
  const cashAccount: AccountRecord = {
    id: 'acct-cash',
    accountNumber: '4012345674',
    orgId,
    ownerMembershipId: null,
    accountType: 'organisation_cash',
    normalBalanceSide: 'debit',
    currency: 'RWF',
    status: 'active',
  };

  beforeEach(() => {
    repository = mock<LoanApplicationRepository>();
    commentRepository = mock<LoanApplicationCommentRepository>();
    voteRepository = mock<LoanApplicationVoteRepository>();
    accountService = mock<AccountService>();
    ledgerService = mock<LedgerService>();
    obligationsService = mock<ObligationsService>();
    policyService = mock<PolicyService>();
    eventEmitter = mock<EventEmitter2>();
    policyService.getLoansPolicy.mockResolvedValue(defaultLoansPolicy);
    obligationsService.getMaxLoanOverdueDays.mockResolvedValue(0);
    obligationsService.createLoanInstallments.mockResolvedValue(0);
    obligationsService.listInstallmentsForLoan.mockResolvedValue([]);
    repository.listRepaymentsForApplication.mockResolvedValue([]);
    accountService.findOwnedAccount.mockResolvedValue(null);
    service = new LoanApplicationsService(
      repository,
      commentRepository,
      voteRepository,
      accountService,
      ledgerService,
      obligationsService,
      policyService,
      eventEmitter,
    );
  });

  describe('create', () => {
    it('lets a member submit a loan application against their own membershipId', async () => {
      repository.create.mockResolvedValue(pendingApplication);

      const result = await service.create(orgId, member, { requestedAmount: 50000, purpose: 'School fees' });

      expect(repository.create).toHaveBeenCalledWith({
        orgId,
        membershipId: member.membershipId,
        requestedAmount: 50000n,
        purpose: 'School fees',
      });
      expect(result.status).toBe('pending');
    });

    it('refuses a treasurer submitting a loan application (no officer-submitted path for loans)', async () => {
      await expect(service.create(orgId, treasurer, { requestedAmount: 50000, purpose: 'x' })).rejects.toThrow(
        StaffCannotSubmitLoanApplicationError,
      );
      expect(repository.create).not.toHaveBeenCalled();
    });

    it('refuses an org_admin submitting a loan application for the same reason', async () => {
      await expect(service.create(orgId, orgAdmin, { requestedAmount: 50000, purpose: 'x' })).rejects.toThrow(
        StaffCannotSubmitLoanApplicationError,
      );
    });

    it('still succeeds even when the member would fail every eligibility rule (soft warning only — create() never gates on eligibility)', async () => {
      repository.create.mockResolvedValue(pendingApplication);
      // A brand-new member with 0 savings fails min_savings_balance, min_membership_duration
      // and would have a $0 max recommended amount — none of that should reach create().
      accountService.ensureMemberSavingsAccount.mockResolvedValue({
        id: 'acct-savings',
        accountNumber: '1012345678',
        orgId,
        ownerMembershipId: member.membershipId,
        accountType: 'member_savings',
        normalBalanceSide: 'credit',
        currency: 'RWF',
        status: 'active',
      });
      accountService.getBalance.mockResolvedValue(0n);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date());

      const result = await service.create(orgId, member, { requestedAmount: 50000, purpose: 'School fees' });

      expect(repository.create).toHaveBeenCalled();
      expect(result.status).toBe('pending');
    });
  });

  describe('getEligibility', () => {
    const savingsAccount: AccountRecord = { ...loanAccount, id: 'acct-savings', accountType: 'member_savings', normalBalanceSide: 'credit' };

    it('evaluates min_savings_balance against the current savings balance', async () => {
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(2000n);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date());
      policyService.getLoansPolicy.mockResolvedValue({
        ...defaultLoansPolicy,
        eligibility: { rules: [{ type: 'min_savings_balance', minBalance: 5000 }] },
      });

      const result = await service.getEligibility(orgId, 'membership-1');

      expect(result.signals).toEqual([
        { type: 'min_savings_balance', passed: false, minBalance: 5000, currentBalance: 2000 },
      ]);
    });

    it('evaluates min_membership_duration against days since joining', async () => {
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(0n);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date(Date.now() - 120 * 24 * 60 * 60 * 1000));
      policyService.getLoansPolicy.mockResolvedValue({
        ...defaultLoansPolicy,
        eligibility: { rules: [{ type: 'min_membership_duration', minDays: 90 }] },
      });

      const result = await service.getEligibility(orgId, 'membership-1');

      expect(result.signals[0]?.passed).toBe(true);
      expect(result.signals[0]?.currentDays).toBeGreaterThanOrEqual(119);
    });

    it('computes maxRecommendedAmount from max_loan_multiple_of_savings and always marks it passed', async () => {
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(10000n);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date());
      policyService.getLoansPolicy.mockResolvedValue({
        ...defaultLoansPolicy,
        eligibility: { rules: [{ type: 'max_loan_multiple_of_savings', multiple: 3 }] },
      });

      const result = await service.getEligibility(orgId, 'membership-1');

      expect(result.maxRecommendedAmount).toBe(30000);
      expect(result.signals).toEqual([
        { type: 'max_loan_multiple_of_savings', passed: true, multiple: 3, currentBalance: 10000, maxRecommendedAmount: 30000 },
      ]);
    });

    it('adds a no_overdue_installment signal only when a block_new_loan tier is configured', async () => {
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(0n);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date());
      obligationsService.getMaxLoanOverdueDays.mockResolvedValue(45);
      policyService.getLoansPolicy.mockResolvedValue({
        ...defaultLoansPolicy,
        eligibility: { rules: [] },
        enforcement: { collectionMode: 'assess_auto_collect_manual', overdueActions: [{ afterDays: 30, action: 'block_new_loan' }] },
      });

      const result = await service.getEligibility(orgId, 'membership-1');

      expect(result.signals).toEqual([
        { type: 'no_overdue_installment', passed: false, overdueDays: 45, blockAfterDays: 30 },
      ]);
    });

    it('omits the no_overdue_installment signal when no block_new_loan tier is configured', async () => {
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(0n);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date());
      policyService.getLoansPolicy.mockResolvedValue({ ...defaultLoansPolicy, eligibility: { rules: [] } });

      const result = await service.getEligibility(orgId, 'membership-1');

      expect(result.signals).toEqual([]);
      expect(result.maxRecommendedAmount).toBeNull();
    });
  });

  describe('approve', () => {
    /** member_loan balance 0 (no prior loan), organisation_cash comfortably funded. */
    function mockHealthyBalances() {
      accountService.getBalance.mockImplementation(async (_org, accountId) =>
        accountId === cashAccount.id ? 500_000n : 0n,
      );
    }

    it('disburses via the ledger (debit member_loan, credit organisation_cash) and marks the application approved', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      accountService.ensureMemberLoanAccount.mockResolvedValue(loanAccount);
      accountService.ensureOrgLevelAccount.mockResolvedValue(cashAccount);
      mockHealthyBalances();
      const posted: PostedTransaction = {
        id: 'txn-loan-1',
        orgId,
        transactionType: 'loan_disbursement',
        description: null,
        idempotencyKey: 'idem-approve-1',
        initiatedBy: treasurer.userId,
        occurredAt: new Date(),
        legs: [],
        replayed: false,
      };
      ledgerService.postTransaction.mockResolvedValue(posted);
      repository.markApproved.mockResolvedValue({
        ...pendingApplication,
        status: 'approved',
        resultingTransactionId: 'txn-loan-1',
        reviewedByUserId: treasurer.userId,
      });

      const result = await service.approve(orgId, treasurer, 'loan-1', 'idem-approve-1', 'Looks good');

      expect(ledgerService.postTransaction).toHaveBeenCalledWith(
        expect.objectContaining({
          orgId,
          transactionType: 'loan_disbursement',
          idempotencyKey: 'idem-approve-1',
          legs: [
            { accountId: loanAccount.id, direction: 'debit', amount: 50000n },
            { accountId: cashAccount.id, direction: 'credit', amount: 50000n },
          ],
        }),
      );
      expect(repository.markApproved).toHaveBeenCalledWith('loan-1', treasurer.userId, 'txn-loan-1', 'Looks good');
      expect(result.status).toBe('approved');
      expect(result.transactionId).toBe('txn-loan-1');
    });

    it('replays a same-key retry of an already-approved application instead of 409ing', async () => {
      const approved = { ...pendingApplication, status: 'approved' as const, resultingTransactionId: 'txn-loan-1' };
      repository.findById.mockResolvedValue(approved);
      ledgerService.findByIdempotencyKey.mockResolvedValue({
        id: 'txn-loan-1',
        orgId,
        transactionType: 'loan_disbursement',
        description: null,
        idempotencyKey: 'idem-approve-1',
        initiatedBy: treasurer.userId,
        occurredAt: new Date(),
        legs: [],
        replayed: true,
      });

      const result = await service.approve(orgId, treasurer, 'loan-1', 'idem-approve-1');

      expect(result.status).toBe('approved');
      expect(result.transactionId).toBe('txn-loan-1');
      expect(repository.markApproved).not.toHaveBeenCalled();
    });

    it('refuses to approve an application that has already been decided', async () => {
      repository.findById.mockResolvedValue({ ...pendingApplication, status: 'rejected' });

      await expect(service.approve(orgId, treasurer, 'loan-1', 'idem-approve-1')).rejects.toThrow(LoanApplicationNotPendingError);
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('refuses to approve a second loan while the member already has an outstanding balance', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      accountService.ensureMemberLoanAccount.mockResolvedValue(loanAccount);
      accountService.ensureOrgLevelAccount.mockResolvedValue(cashAccount);
      accountService.getBalance.mockResolvedValue(30000n);

      await expect(service.approve(orgId, treasurer, 'loan-1', 'idem-approve-2')).rejects.toThrow(MemberAlreadyHasOutstandingLoanError);
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('refuses to disburse a loan the organisation cannot fund (allowOverdraft = false)', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      accountService.ensureMemberLoanAccount.mockResolvedValue(loanAccount);
      accountService.ensureOrgLevelAccount.mockResolvedValue(cashAccount);
      // no prior loan, but org cash (10,000) < requested (50,000)
      accountService.getBalance.mockImplementation(async (_org, accountId) =>
        accountId === cashAccount.id ? 10_000n : 0n,
      );

      await expect(service.approve(orgId, treasurer, 'loan-1', 'idem-approve-3')).rejects.toThrow(InsufficientOrgFundsError);
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('allows an under-funded disbursement when the policy opts into overdraft lending', async () => {
      policyService.getLoansPolicy.mockResolvedValue({
        ...defaultLoansPolicy,
        approval: { ...defaultLoansPolicy.approval, allowOverdraft: true },
      });
      repository.findById.mockResolvedValue(pendingApplication);
      accountService.ensureMemberLoanAccount.mockResolvedValue(loanAccount);
      accountService.ensureOrgLevelAccount.mockResolvedValue(cashAccount);
      accountService.getBalance.mockImplementation(async (_org, accountId) =>
        accountId === cashAccount.id ? 10_000n : 0n,
      );
      ledgerService.postTransaction.mockResolvedValue({
        id: 'txn-loan-2',
        orgId,
        transactionType: 'loan_disbursement',
        description: null,
        idempotencyKey: 'idem-approve-4',
        initiatedBy: treasurer.userId,
        occurredAt: new Date(),
        legs: [],
        replayed: false,
      });
      repository.markApproved.mockResolvedValue({
        ...pendingApplication,
        status: 'approved',
        resultingTransactionId: 'txn-loan-2',
      });

      await service.approve(orgId, treasurer, 'loan-1', 'idem-approve-4');

      expect(ledgerService.postTransaction).toHaveBeenCalled();
    });
  });

  describe('reject', () => {
    it('marks the application rejected without touching the ledger', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      repository.markRejected.mockResolvedValue({ ...pendingApplication, status: 'rejected', decisionReason: 'Amount too high' });

      const result = await service.reject(orgId, treasurer, 'loan-1', 'Amount too high');

      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
      expect(repository.markRejected).toHaveBeenCalledWith('loan-1', treasurer.userId, 'Amount too high');
      expect(result.status).toBe('rejected');
    });
  });

  describe('ownership scoping', () => {
    it('404s a member trying to read another membership\'s application', async () => {
      repository.findById.mockResolvedValue({ ...pendingApplication, membershipId: 'someone-elses-membership' });

      await expect(service.get(orgId, member, 'loan-1')).rejects.toThrow(LoanApplicationNotFoundError);
    });

    it('scopes list() to the caller\'s own membershipId for a member', async () => {
      repository.list.mockResolvedValue({ items: [], total: 0 });

      await service.list(orgId, member, { page: 1, pageSize: 20 });

      expect(repository.list).toHaveBeenCalledWith(orgId, { page: 1, pageSize: 20, membershipId: member.membershipId });
    });
  });

  describe('addComment', () => {
    it('lets the applying member comment on their own application', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      commentRepository.create.mockResolvedValue({ id: 'c1', orgId, loanApplicationId: 'loan-1', authorUserId: member.userId, body: 'ok', createdAt: new Date() });

      await service.addComment(orgId, member, 'loan-1', 'ok');

      expect(commentRepository.create).toHaveBeenCalledWith(orgId, 'loan-1', member.userId, 'ok');
    });

    it('lets staff comment on any application in their org', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      commentRepository.create.mockResolvedValue({ id: 'c2', orgId, loanApplicationId: 'loan-1', authorUserId: treasurer.userId, body: 'reply', createdAt: new Date() });

      await service.addComment(orgId, treasurer, 'loan-1', 'reply');

      expect(commentRepository.create).toHaveBeenCalledWith(orgId, 'loan-1', treasurer.userId, 'reply');
    });
  });

  describe('get (credit summary)', () => {
    it('builds an informational credit summary from savings balance, tenure, and past claim counts', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      commentRepository.listForApplication.mockResolvedValue([]);
      const savingsAccount: AccountRecord = { ...loanAccount, id: 'acct-savings', accountType: 'member_savings', normalBalanceSide: 'credit' };
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(15000n);
      const joinedAt = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
      repository.findMembershipJoinedAt.mockResolvedValue(joinedAt);
      repository.countPaymentClaimsByStatus.mockImplementation(async (_membershipId, status) => (status === 'verified' ? 4 : 1));

      const result = await service.get(orgId, treasurer, 'loan-1');

      expect(result.creditSummary.savingsBalance).toBe(15000);
      expect(result.creditSummary.verifiedContributionsCount).toBe(4);
      expect(result.creditSummary.rejectedContributionsCount).toBe(1);
      expect(result.creditSummary.memberSinceDays).toBeGreaterThanOrEqual(29);
      expect(result.issuedLoan).toBeNull();
    });

    it('also includes the soft-warning eligibility signals alongside the credit summary', async () => {
      repository.findById.mockResolvedValue(pendingApplication);
      commentRepository.listForApplication.mockResolvedValue([]);
      const savingsAccount: AccountRecord = { ...loanAccount, id: 'acct-savings', accountType: 'member_savings', normalBalanceSide: 'credit' };
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(15000n);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date());
      repository.countPaymentClaimsByStatus.mockResolvedValue(0);

      const result = await service.get(orgId, treasurer, 'loan-1');

      expect(result.eligibility.signals).toHaveLength(3);
      expect(result.eligibility.signals.map((s) => s.type)).toEqual([
        'min_membership_duration',
        'min_savings_balance',
        'max_loan_multiple_of_savings',
      ]);
    });

    it('attaches issued-loan schedule and repayment totals once the loan has been paid out', async () => {
      repository.findById.mockResolvedValue({
        ...pendingApplication,
        status: 'approved',
        resultingTransactionId: 'tx-1',
        reviewedAt: new Date('2026-01-15T00:00:00.000Z'),
      });
      commentRepository.listForApplication.mockResolvedValue([]);
      const savingsAccount: AccountRecord = { ...loanAccount, id: 'acct-savings', accountType: 'member_savings', normalBalanceSide: 'credit' };
      accountService.ensureMemberSavingsAccount.mockResolvedValue(savingsAccount);
      accountService.getBalance.mockResolvedValue(50000n);
      accountService.findOwnedAccount.mockResolvedValue(loanAccount);
      repository.findMembershipJoinedAt.mockResolvedValue(new Date());
      repository.countPaymentClaimsByStatus.mockResolvedValue(0);
      obligationsService.listInstallmentsForLoan.mockResolvedValue([
        {
          id: 'inst-1',
          orgId,
          membershipId: 'membership-1',
          obligationType: 'loan_installment',
          sourceType: 'loan_application',
          sourceId: 'loan-1',
          amount: 25000,
          paidAmount: 10000,
          remainingAmount: 15000,
          dueDate: '2026-02-15T00:00:00.000Z',
          status: 'pending',
          description: 'Loan installment 1 of 2',
          paidTransactionId: null,
          createdAt: '2026-01-15T00:00:00.000Z',
        },
        {
          id: 'inst-2',
          orgId,
          membershipId: 'membership-1',
          obligationType: 'loan_installment',
          sourceType: 'loan_application',
          sourceId: 'loan-1',
          amount: 25000,
          paidAmount: 0,
          remainingAmount: 25000,
          dueDate: '2026-03-15T00:00:00.000Z',
          status: 'pending',
          description: 'Loan installment 2 of 2',
          paidTransactionId: null,
          createdAt: '2026-01-15T00:00:00.000Z',
        },
      ]);
      repository.listRepaymentsForApplication.mockResolvedValue([
        {
          id: 'rep-1',
          amount: 10000n,
          method: 'cash',
          reference: null,
          status: 'verified',
          createdAt: new Date('2026-02-01T00:00:00.000Z'),
          reviewedAt: new Date('2026-02-01T00:00:00.000Z'),
        },
      ]);

      const result = await service.get(orgId, treasurer, 'loan-1');

      expect(result.issuedLoan).toMatchObject({
        disbursedAmount: 50000,
        totalDue: 50000,
        totalRepaid: 10000,
        remainingAmount: 40000,
        nextDueDate: '2026-02-15T00:00:00.000Z',
        overdueInstallmentsCount: 0,
        loanAccountNumber: loanAccount.accountNumber,
      });
      expect(result.issuedLoan?.installments).toHaveLength(2);
      expect(result.issuedLoan?.repayments).toHaveLength(1);
    });
  });

  describe('committee voting', () => {
    const quorumPolicy = {
      ...defaultLoansPolicy,
      approval: { mode: 'quorum' as const, threshold: 2, allowOverdraft: false, expiresAfterDays: 14 },
    };

    it('castVote is rejected when the org uses single-approver mode', async () => {
      await expect(service.castVote(orgId, treasurer, 'loan-1', 'approve', null)).rejects.toThrow(LoanVotingNotEnabledError);
    });

    it('approve() records a vote instead of disbursing when the org uses quorum mode', async () => {
      policyService.getLoansPolicy.mockResolvedValue(quorumPolicy);
      repository.findById.mockResolvedValue(pendingApplication);
      repository.countActiveStaff.mockResolvedValue(3);
      voteRepository.tally.mockResolvedValue({ approvals: 1, rejections: 0, total: 1 });

      const result = await service.approve(orgId, treasurer, 'loan-1', 'idem-x', 'looks fine');

      expect(repository.snapshotVoterRequirements).toHaveBeenCalledWith('loan-1', 2, 3);
      expect(voteRepository.upsert).toHaveBeenCalledWith(orgId, 'loan-1', treasurer.userId, 'approve', 'looks fine');
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
      expect(result.status).toBe('pending');
    });

    it('flips the application to approved once the approval threshold is reached', async () => {
      policyService.getLoansPolicy.mockResolvedValue(quorumPolicy);
      repository.findById.mockResolvedValue({ ...pendingApplication, status: 'under_review', requiredApprovals: 2, eligibleVoterCount: 3 });
      voteRepository.tally.mockResolvedValue({ approvals: 2, rejections: 0, total: 2 });
      repository.setStatus.mockResolvedValue({ ...pendingApplication, status: 'approved' });

      const result = await service.castVote(orgId, orgAdmin, 'loan-1', 'approve', null);

      expect(repository.setStatus).toHaveBeenCalledWith('loan-1', 'approved', { reviewedByUserId: orgAdmin.userId });
      expect(result.status).toBe('approved');
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'loan_application.outcome',
        expect.objectContaining({ membershipId: 'membership-1', outcome: 'approved' }),
      );
    });

    it('expireStaleApplicationsForOrg expires overdue committee applications and notifies each borrower', async () => {
      policyService.getLoansPolicy.mockResolvedValue(quorumPolicy);
      repository.expireStaleApplications.mockResolvedValue([
        { id: 'loan-1', membershipId: 'membership-1' },
        { id: 'loan-2', membershipId: 'membership-2' },
      ]);

      const count = await service.expireStaleApplicationsForOrg(orgId);

      expect(count).toBe(2);
      expect(eventEmitter.emit).toHaveBeenCalledWith(
        'loan_application.outcome',
        expect.objectContaining({ membershipId: 'membership-2', outcome: 'expired' }),
      );
    });

    it('expireStaleApplicationsForOrg is a no-op for single-approver orgs', async () => {
      policyService.getLoansPolicy.mockResolvedValue(defaultLoansPolicy);
      const count = await service.expireStaleApplicationsForOrg(orgId);
      expect(count).toBe(0);
      expect(repository.expireStaleApplications).not.toHaveBeenCalled();
    });

    it('disburse() refuses an application that has not been approved', async () => {
      repository.findById.mockResolvedValue({ ...pendingApplication, status: 'under_review' });

      await expect(service.disburse(orgId, treasurer, 'loan-1', 'idem-d1')).rejects.toThrow(LoanNotAwaitingDisbursementError);
      expect(ledgerService.postTransaction).not.toHaveBeenCalled();
    });

    it('disburse() posts the ledger transaction and marks the application disbursed', async () => {
      policyService.getLoansPolicy.mockResolvedValue(quorumPolicy);
      repository.findById.mockResolvedValue({ ...pendingApplication, status: 'approved' });
      accountService.ensureMemberLoanAccount.mockResolvedValue(loanAccount);
      accountService.ensureOrgLevelAccount.mockResolvedValue(cashAccount);
      accountService.getBalance.mockImplementation(async (_org, accountId) => (accountId === cashAccount.id ? 500_000n : 0n));
      ledgerService.postTransaction.mockResolvedValue({
        id: 'txn-disb-1',
        orgId,
        transactionType: 'loan_disbursement',
        description: null,
        idempotencyKey: 'idem-d2',
        initiatedBy: treasurer.userId,
        occurredAt: new Date(),
        legs: [],
        replayed: false,
      });
      repository.setStatus.mockResolvedValue({ ...pendingApplication, status: 'disbursed', resultingTransactionId: 'txn-disb-1' });

      const result = await service.disburse(orgId, treasurer, 'loan-1', 'idem-d2');

      expect(ledgerService.postTransaction).toHaveBeenCalled();
      expect(repository.setStatus).toHaveBeenCalledWith('loan-1', 'disbursed', { resultingTransactionId: 'txn-disb-1' });
      expect(result.status).toBe('disbursed');
    });
  });
});
