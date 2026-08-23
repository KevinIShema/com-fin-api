-- Member messages: a general-purpose "member asks admin something" channel,
-- following payment_claim's submit/resolve shape but without a ledger side
-- effect. One new additive table, no changes to any existing table.

SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- CreateTable
CREATE TABLE "member_message" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "meeting_id" UUID,
    "subject" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "submitted_by_user_id" UUID NOT NULL,
    "resolved_by_user_id" UUID,
    "resolved_at" TIMESTAMPTZ(6),
    "resolution_note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_message_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "member_message_org_id_status_idx" ON "member_message"("org_id", "status");

-- CreateIndex
CREATE INDEX "member_message_org_id_membership_id_idx" ON "member_message"("org_id", "membership_id");

-- AddForeignKey
ALTER TABLE "member_message" ADD CONSTRAINT "member_message_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "member_message" ADD CONSTRAINT "member_message_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
-- Nullable, ON DELETE SET NULL: a message shouldn't vanish if its meeting is later deleted.
ALTER TABLE "member_message" ADD CONSTRAINT "member_message_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "meeting"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "member_message" ADD CONSTRAINT "member_message_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "member_message" ADD CONSTRAINT "member_message_resolved_by_user_id_fkey" FOREIGN KEY ("resolved_by_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- CHECK constraint on status, matching this project's enum-like-text-column convention.
ALTER TABLE "member_message" ADD CONSTRAINT "member_message_status_check"
  CHECK (status IN ('pending', 'resolved', 'dismissed'));

-- Row-Level Security: standard single-clause tenant_isolation.
ALTER TABLE "member_message" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "member_message" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "member_message"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
