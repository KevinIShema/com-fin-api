-- Committee loan approval: a loan_application_vote table plus the fields the
-- application needs to run a voting round (snapshotted requirements, wider
-- status set). approval.mode = 'single' orgs are unaffected — they never
-- create votes and keep the pending → approved/disbursed path.

-- AlterTable: new snapshot columns on loan_application
ALTER TABLE "loan_application" ADD COLUMN "required_approvals" INTEGER;
ALTER TABLE "loan_application" ADD COLUMN "eligible_voter_count" INTEGER;

-- Widen the status CHECK to admit the voting-round states.
ALTER TABLE "loan_application" DROP CONSTRAINT "loan_application_status_check";
ALTER TABLE "loan_application"
  ADD CONSTRAINT "loan_application_status_check"
  CHECK (status IN ('pending','under_review','approved','disbursed','rejected','expired'));

-- CreateTable
CREATE TABLE "loan_application_vote" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "application_id" UUID NOT NULL,
    "voter_user_id" UUID NOT NULL,
    "decision" TEXT NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "loan_application_vote_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "loan_application_vote_application_id_voter_user_id_key" ON "loan_application_vote"("application_id", "voter_user_id");

-- CreateIndex
CREATE INDEX "loan_application_vote_org_id_application_id_idx" ON "loan_application_vote"("org_id", "application_id");

-- AddForeignKey
ALTER TABLE "loan_application_vote" ADD CONSTRAINT "loan_application_vote_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "loan_application"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application_vote" ADD CONSTRAINT "loan_application_vote_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "loan_application_vote" ADD CONSTRAINT "loan_application_vote_voter_user_id_fkey" FOREIGN KEY ("voter_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK: decision is one of the two allowed values.
ALTER TABLE "loan_application_vote"
  ADD CONSTRAINT "loan_application_vote_decision_check" CHECK (decision IN ('approve','reject'));

-- Row-Level Security: standard single-clause tenant_isolation, same as
-- loan_application / loan_application_comment.
ALTER TABLE "loan_application_vote" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "loan_application_vote" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "loan_application_vote"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
