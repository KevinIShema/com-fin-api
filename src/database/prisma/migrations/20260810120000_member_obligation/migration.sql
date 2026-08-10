CREATE TABLE "member_obligation" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "obligation_type" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" UUID,
    "amount" BIGINT NOT NULL,
    "due_date" TIMESTAMPTZ(6),
    "status" TEXT NOT NULL DEFAULT 'pending',
    "description" TEXT,
    "policy_snapshot" JSONB,
    "paid_transaction_id" UUID,
    "waived_by_user_id" UUID,
    "waived_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_obligation_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "member_obligation" ADD CONSTRAINT "member_obligation_org_id_fkey"
  FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "member_obligation" ADD CONSTRAINT "member_obligation_membership_id_fkey"
  FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "member_obligation"
  ADD CONSTRAINT "member_obligation_status_check"
  CHECK (status IN ('pending', 'overdue', 'paid', 'waived'));

ALTER TABLE "member_obligation"
  ADD CONSTRAINT "member_obligation_type_check"
  CHECK (obligation_type IN ('meeting_fine', 'loan_installment', 'contribution_penalty', 'late_fee'));

CREATE INDEX "member_obligation_org_id_membership_id_status_idx"
  ON "member_obligation"("org_id", "membership_id", "status");
CREATE INDEX "member_obligation_org_id_status_due_date_idx"
  ON "member_obligation"("org_id", "status", "due_date");

ALTER TABLE "member_obligation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "member_obligation" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "member_obligation"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
