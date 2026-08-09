-- Ledger reversal: a purely additive linking table. Does not touch
-- transaction/ledger_entry at all — a reversal is a second, ordinary
-- transaction (type 'correction', already an allowed value) whose legs
-- mirror the original's; this table just records which reversed which.

SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- CreateTable
CREATE TABLE "transaction_reversal" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "original_transaction_id" UUID NOT NULL,
    "reversal_transaction_id" UUID NOT NULL,
    "reason" TEXT NOT NULL,
    "initiated_by_user_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transaction_reversal_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "transaction_reversal_original_transaction_id_key" ON "transaction_reversal"("original_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "transaction_reversal_reversal_transaction_id_key" ON "transaction_reversal"("reversal_transaction_id");

-- CreateIndex
CREATE INDEX "transaction_reversal_org_id_idx" ON "transaction_reversal"("org_id");

-- AddForeignKey
ALTER TABLE "transaction_reversal" ADD CONSTRAINT "transaction_reversal_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "transaction_reversal" ADD CONSTRAINT "transaction_reversal_original_transaction_id_fkey" FOREIGN KEY ("original_transaction_id") REFERENCES "transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "transaction_reversal" ADD CONSTRAINT "transaction_reversal_reversal_transaction_id_fkey" FOREIGN KEY ("reversal_transaction_id") REFERENCES "transaction"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "transaction_reversal" ADD CONSTRAINT "transaction_reversal_initiated_by_user_id_fkey" FOREIGN KEY ("initiated_by_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Row-Level Security: standard single-clause tenant_isolation.
ALTER TABLE "transaction_reversal" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transaction_reversal" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "transaction_reversal"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
