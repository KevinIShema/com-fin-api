-- FK validation below reads through RLS-forced tables (enquiry, enquiry_reply),
-- which needs app.current_org_id set for the duration of this migration — same
-- preamble used by every migration that adds an FK onto an already/newly
-- RLS-forced table.
SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- Advisory tenant caps a platform operator can set per org (blank = unlimited).
-- Nothing enforces these yet — see plan doc; this is the data model only.
ALTER TABLE "organisation" ADD COLUMN "max_members" INTEGER;
ALTER TABLE "organisation" ADD COLUMN "max_monthly_volume" INTEGER;

-- A lightweight org-to-platform-staff message thread. Deliberately NOT a
-- support-ticket system: no priority, no assignment, no SLA timers.
CREATE TABLE "enquiry" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "submitted_by_user_id" UUID NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'open',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiry_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "enquiry_reply" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "enquiry_id" UUID NOT NULL,
    "author_user_id" UUID NOT NULL,
    "is_staff_reply" BOOLEAN NOT NULL DEFAULT false,
    "message" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enquiry_reply_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "enquiry_org_id_status_idx" ON "enquiry"("org_id", "status");
CREATE INDEX "enquiry_reply_enquiry_id_created_at_idx" ON "enquiry_reply"("enquiry_id", "created_at");

ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_submitted_by_user_id_fkey" FOREIGN KEY ("submitted_by_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "enquiry_reply" ADD CONSTRAINT "enquiry_reply_org_id_fkey" FOREIGN KEY ("org_id") REFERENCES "organisation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enquiry_reply" ADD CONSTRAINT "enquiry_reply_enquiry_id_fkey" FOREIGN KEY ("enquiry_id") REFERENCES "enquiry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "enquiry_reply" ADD CONSTRAINT "enquiry_reply_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "enquiry" ADD CONSTRAINT "enquiry_status_check" CHECK (status IN ('open', 'resolved'));

ALTER TABLE "enquiry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "enquiry" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "enquiry"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "enquiry_reply" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "enquiry_reply" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "enquiry_reply"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
