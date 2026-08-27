export type PolicyEnforcementMode = 'manual' | 'assess_auto_collect_manual' | 'auto';

export interface MeetingFineRule {
  trigger: 'absent' | 'late' | 'excused';
  amount: number;
  graceMinutes?: number;
}

export interface MeetingsModulePolicy {
  fines: {
    enabled: boolean;
    mode: PolicyEnforcementMode;
    autoAssessOnFinalize: boolean;
    excusedExempt: boolean;
    rules: MeetingFineRule[];
  };
}

export interface LoanInstallmentPolicy {
  frequency: 'weekly' | 'biweekly' | 'monthly';
  graceDays: number;
}

export interface LoanEnforcementAction {
  afterDays: number;
  action: 'notify_member' | 'assess_late_fee' | 'block_new_loan';
  amount?: number;
}

export interface MinSavingsBalanceRule {
  type: 'min_savings_balance';
  /** Whole RWF — member's current savings balance must be at least this. */
  minBalance: number;
}

export interface MinMembershipDurationRule {
  type: 'min_membership_duration';
  /** Days since the member joined this organisation. */
  minDays: number;
}

export interface MaxLoanMultipleOfSavingsRule {
  type: 'max_loan_multiple_of_savings';
  /** Recommended max loan = multiple * current savings balance. */
  multiple: number;
}

/**
 * A fixed v1 catalog of rule types (discriminated union), not a general
 * expression engine — matches the existing overdueActions/fines.rules
 * pattern. Admins can add/remove/reconfigure instances of these types per
 * org; a genuinely new rule type needs a developer to add a case here.
 */
export type EligibilityRule = MinSavingsBalanceRule | MinMembershipDurationRule | MaxLoanMultipleOfSavingsRule;

export interface LoanApprovalPolicy {
  /**
   * 'single'  — any one staff member with loan_application:update approves
   *             and disburses in one step (the pre-committee-voting default).
   * 'quorum'  — needs `threshold` approve votes before it can be disbursed.
   * 'unanimous' — every eligible voter must approve.
   */
  mode: 'single' | 'quorum' | 'unanimous';
  /** Approve votes required when mode = 'quorum'. Ignored otherwise. */
  threshold: number;
  /**
   * When false (default), a loan cannot be disbursed if it would push
   * organisation_cash below zero — see InsufficientOrgFundsError.
   */
  allowOverdraft: boolean;
  /**
   * A committee application still un-decided this many days after submission
   * is auto-expired by the daily cron. Ignored for mode = 'single'.
   */
  expiresAfterDays: number;
}

export interface LoansModulePolicy {
  profitModel: 'flat_total';
  defaultInterestRate: number;
  defaultTermMonths: number;
  approval: LoanApprovalPolicy;
  schedule: LoanInstallmentPolicy;
  enforcement: {
    collectionMode: PolicyEnforcementMode;
    overdueActions: LoanEnforcementAction[];
  };
  /**
   * Soft-warning-only signals shown to the member before/at application and
   * to staff reviewing it — never an automated block. The existing
   * "no overdue loan" block is NOT duplicated here; it stays driven by
   * enforcement.overdueActions' block_new_loan tier (see
   * LoanApplicationsService.getEligibility / .create).
   */
  eligibility: {
    rules: EligibilityRule[];
  };
}

export type ModulePolicy = MeetingsModulePolicy | LoansModulePolicy;
