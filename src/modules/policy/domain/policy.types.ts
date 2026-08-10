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

export interface LoansModulePolicy {
  profitModel: 'flat_total';
  defaultInterestRate: number;
  defaultTermMonths: number;
  schedule: LoanInstallmentPolicy;
  enforcement: {
    collectionMode: PolicyEnforcementMode;
    overdueActions: LoanEnforcementAction[];
  };
}

export type ModulePolicy = MeetingsModulePolicy | LoansModulePolicy;
