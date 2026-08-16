-- Adds 'loan_overdue' as a valid notification category for the new loan
-- overdue-enforcement cron (LoanOverdueEnforcementCron / ObligationsService
-- .runLoanOverdueEnforcementForOrg), which notifies a member the first time
-- each configured "notify_member" tier in their org's loans policy fires.
ALTER TABLE "notification" DROP CONSTRAINT "notification_category_check";
ALTER TABLE "notification"
  ADD CONSTRAINT "notification_category_check"
  CHECK (category IN ('payment_confirmation','contribution_reminder','meeting_reminder','announcement','loan_overdue'));
