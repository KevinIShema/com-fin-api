-- Loan applications: a second, deliberately decoupled feature alongside
-- payment_claim. Same shape of decision (submit -> staff reviews -> approve/
-- reject), but with an open comment thread instead of a single verify step,
-- and approval disburses via the ledger in one step (see LoanApplicationsService).
-- No guarantor requirement, no automated credit-score gate for this version.

-- The FK constraints below reference "transaction" and "membership", both of
-- which already have FORCE ROW LEVEL SECURITY from earlier migrations — FORCE
-- means RLS applies even to this migration role (the table owner), not just
-- ordinary application sessions. Validating a new FK constraint requires
-- Postgres to evaluate those tables' RLS policies, which call
-- current_setting('app.current_org_id') with missing_ok=false; this custom GUC
-- has never been touched by this migration session, so without setting it
-- first that call throws "unrecognized configuration parameter" rather than
-- an empty-string/unset value. Set it (transaction-local, matching every
-- other use of this GUC) to any well-formed UUID before the FK-creating
-- statements — the tables being constrained are empty at migration time, so
-- the actual value never gates a real row.
SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- CreateTable
CREATE TABLE "loan_application" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "requested_amount" BIGINT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "decision_reason" TEXT,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "resulting_transaction_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_application_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "loan_application_comment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "loan_application_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_application_comment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loan_application_resulting_transaction_id_key" ON "loan_application"("resulting_transaction_id");

-- CreateIndex
CREATE INDEX "loan_application_org_id_status_idx" ON "loan_application"("org_id", "status");

-- CreateIndex
CREATE INDEX "loan_application_comment_loan_application_id_created_at_idx" ON "loan_application_comment"("loan_application_id", "created_at");

-- AddForeignKey
ALTER TABLE "loan_application" ADD CONSTRAINT "loan_application_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application" ADD CONSTRAINT "loan_application_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application" ADD CONSTRAINT "loan_application_resulting_transaction_id_fkey" FOREIGN KEY ("resulting_transaction_id") REFERENCES "transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application" ADD CONSTRAINT "loan_application_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application_comment" ADD CONSTRAINT "loan_application_comment_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application_comment" ADD CONSTRAINT "loan_application_comment_loan_application_id_fkey" FOREIGN KEY ("loan_application_id") REFERENCES "loan_application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application_comment" ADD CONSTRAINT "loan_application_comment_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraints (Prisma cannot express these declaratively — see
-- 20260730125104_checks_and_partial_indexes for the original convention).
ALTER TABLE "loan_application"
  ADD CONSTRAINT "loan_application_requested_amount_positive_check" CHECK (requested_amount > 0),
  ADD CONSTRAINT "loan_application_status_check" CHECK (status IN ('pending','approved','rejected'));

-- Extend the two existing enum-like CHECK constraints to admit the new
-- loan-disbursement leg types. DROP + re-ADD is the only way to widen a CHECK's
-- allowed value list in Postgres.
ALTER TABLE "account" DROP CONSTRAINT "account_type_check";
ALTER TABLE "account"
  ADD CONSTRAINT "account_type_check" CHECK (account_type IN ('member_savings','rotation_pool','organisation_cash','organisation_fee_income','member_loan'));

ALTER TABLE "transaction" DROP CONSTRAINT "transaction_type_check";
ALTER TABLE "transaction"
  ADD CONSTRAINT "transaction_type_check" CHECK (transaction_type IN ('contribution','rotation_payout','fee','correction','manual_adjustment','loan_disbursement'));

-- Row-Level Security: standard single-clause tenant_isolation, same as every
-- other org-scoped table with no "not yet org-scoped" read requirement (see
-- docs/architecture/multi-tenancy.md).
ALTER TABLE "loan_application" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loan_application" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "loan_application"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "loan_application_comment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loan_application_comment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "loan_application_comment"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
