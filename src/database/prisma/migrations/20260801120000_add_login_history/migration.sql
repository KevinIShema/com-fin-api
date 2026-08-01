-- CreateTable
CREATE TABLE "login_history" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_address" TEXT,
    "user_agent" TEXT,
    "outcome" TEXT NOT NULL,

    CONSTRAINT "login_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "login_history_user_id_occurred_at_idx" ON "login_history"("user_id", "occurred_at");

-- AddForeignKey
ALTER TABLE "login_history" ADD CONSTRAINT "login_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraint on outcome, matching this project's convention of enum-like
-- text columns enforced via CHECK rather than a Postgres native enum (see
-- schema.prisma's top-of-file comment).
ALTER TABLE "login_history" ADD CONSTRAINT "login_history_outcome_check"
  CHECK (outcome IN ('success', 'failed_credentials', 'failed_mfa'));
