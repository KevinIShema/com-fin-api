-- Loan servicing: interest/term storage on loan_application (data only, no
-- amortization/compounding logic), plus loan_repayment mirroring
-- payment_claim's own claim -> staff verifies/rejects -> verify posts a
-- ledger transaction shape.

SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- AlterTable
ALTER TABLE "loan_application" ADD COLUMN "interest_rate" DECIMAL(5,2);
ALTER TABLE "loan_application" ADD COLUMN "term_months" INTEGER;

-- CreateTable
CREATE TABLE "loan_repayment" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "loan_application_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "amount" BIGINT NOT NULL,
    "method" TEXT NOT NULL,
    "reference" TEXT,
    "notes" TEXT,
    "idempotency_key" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "submitted_by_user_id" UUID NOT NULL,
    "reviewed_by_user_id" UUID,
    "reviewed_at" TIMESTAMPTZ(6),
    "rejection_reason" TEXT,
    "resulting_transaction_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_repayment_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loan_repayment_resulting_transaction_id_key" ON "loan_repayment"("resulting_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "loan_repayment_org_id_idempotency_key_key" ON "loan_repayment"("org_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "loan_repayment_org_id_status_idx" ON "loan_repayment"("org_id", "status");

-- CreateIndex
CREATE INDEX "loan_repayment_loan_application_id_idx" ON "loan_repayment"("loan_application_id");

-- AddForeignKey
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_loan_application_id_fkey" FOREIGN KEY ("loan_application_id") REFERENCES "loan_application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_reviewed_by_user_id_fkey" FOREIGN KEY ("reviewed_by_user_id") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "loan_repayment" ADD CONSTRAINT "loan_repayment_resulting_transaction_id_fkey" FOREIGN KEY ("resulting_transaction_id") REFERENCES "transaction"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- CHECK constraints
ALTER TABLE "loan_repayment"
  ADD CONSTRAINT "loan_repayment_amount_positive_check" CHECK (amount > 0),
  ADD CONSTRAINT "loan_repayment_status_check" CHECK (status IN ('pending','verified','rejected'));

-- Widen transaction_type_check (DROP + re-ADD is the only way to widen a CHECK's allowed value list).
ALTER TABLE "transaction" DROP CONSTRAINT "transaction_type_check";
ALTER TABLE "transaction"
  ADD CONSTRAINT "transaction_type_check" CHECK (transaction_type IN ('contribution','rotation_payout','fee','correction','manual_adjustment','loan_disbursement','loan_repayment'));

-- Row-Level Security: standard single-clause tenant_isolation.
ALTER TABLE "loan_repayment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loan_repayment" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "loan_repayment"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
