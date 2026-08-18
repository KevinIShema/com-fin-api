-- FK validation below reads through `meeting`'s RLS policy (RLS FORCE'd),
-- which needs app.current_org_id set for the duration of this migration —
-- see the same preamble on every other migration that adds an FK onto an
-- already-RLS-forced table.
SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

CREATE TABLE "meeting_rsvp" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "org_id" UUID NOT NULL,
    "meeting_id" UUID NOT NULL,
    "membership_id" UUID NOT NULL,
    "status" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "meeting_rsvp_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "meeting_rsvp_meeting_id_membership_id_key" ON "meeting_rsvp"("meeting_id", "membership_id");
CREATE INDEX "meeting_rsvp_org_id_membership_id_idx" ON "meeting_rsvp"("org_id", "membership_id");

ALTER TABLE "meeting_rsvp" ADD CONSTRAINT "meeting_rsvp_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "meeting"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "meeting_rsvp" ADD CONSTRAINT "meeting_rsvp_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "membership"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
