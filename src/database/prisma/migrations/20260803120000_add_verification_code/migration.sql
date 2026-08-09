-- CreateTable
CREATE TABLE "verification_code" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "purpose" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "verification_code_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "verification_code_user_id_purpose_consumed_at_idx" ON "verification_code"("user_id", "purpose", "consumed_at");

-- AddForeignKey
ALTER TABLE "verification_code" ADD CONSTRAINT "verification_code_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraint on purpose, matching this project's convention of enum-like
-- text columns enforced via CHECK rather than a Postgres native enum (see
-- schema.prisma's top-of-file comment). Only 'password_reset' is used today;
-- widen this (DROP + re-ADD, same pattern as transaction_type_check) if a
-- second purpose (e.g. email verification) is ever added.
ALTER TABLE "verification_code" ADD CONSTRAINT "verification_code_purpose_check"
  CHECK (purpose IN ('password_reset'));
