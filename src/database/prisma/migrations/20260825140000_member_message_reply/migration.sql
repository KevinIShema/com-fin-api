-- FK validation below reads through an RLS-forced table (member_message),
-- which needs app.current_org_id set for the duration of this migration —
-- same preamble used by every migration that adds an FK onto an
-- already-RLS-forced table.
SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

CREATE TABLE "member_message_reply" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "member_message_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "is_staff_reply" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "member_message_reply_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "member_message_reply_member_message_id_created_at_idx" ON "member_message_reply"("member_message_id", "created_at");

ALTER TABLE "member_message_reply" ADD CONSTRAINT "member_message_reply_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "member_message_reply" ADD CONSTRAINT "member_message_reply_member_message_id_fkey" FOREIGN KEY ("member_message_id") REFERENCES "member_message"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "member_message_reply" ADD CONSTRAINT "member_message_reply_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "member_message_reply" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "member_message_reply" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "member_message_reply"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
