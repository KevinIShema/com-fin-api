-- FK validation below reads through `membership_invite`'s RLS policy (RLS
-- FORCE'd), which needs app.current_org_id set for the duration of this
-- migration — see the same preamble on every other migration that adds an
-- FK onto an already-RLS-forced table.
SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- Terms & conditions text an org admin sets, shown to invited members before they accept.
ALTER TABLE "organisation" ADD COLUMN "terms_and_conditions" TEXT;

-- Let a membership_invite be resolved to the specific existing user it targets
-- (invite() only ever matches an existing user), and snapshot the org's terms
-- text as they stood at invite time so a later edit doesn't change what a
-- pending invite already showed / what was agreed to.
ALTER TABLE "membership_invite" ADD COLUMN "user_id" UUID;
ALTER TABLE "membership_invite" ADD COLUMN "terms_snapshot" TEXT;
ALTER TABLE "membership_invite" ADD COLUMN "agreed_to_terms_at" TIMESTAMPTZ(6);

ALTER TABLE "membership_invite" ADD CONSTRAINT "membership_invite_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE INDEX "membership_invite_user_id_status_idx" ON "membership_invite"("user_id", "status");

-- Add 'declined' (member-initiated) alongside the existing admin/system statuses.
ALTER TABLE "membership_invite" DROP CONSTRAINT "membership_invite_status_check";
ALTER TABLE "membership_invite" ADD CONSTRAINT "membership_invite_status_check"
  CHECK (status IN ('pending', 'accepted', 'expired', 'revoked', 'declined'));

-- Let the invited user read their own pending invites cross-org before they've
-- selected/joined any org — same dual-mode shape as the "membership" table's
-- policy (org-scoped OR own-user-scoped reads; writes stay org-scoped only).
DROP POLICY "tenant_isolation" ON "membership_invite";
CREATE POLICY "tenant_isolation" ON "membership_invite"
  USING (
    org_id = current_setting('app.current_org_id', true)::uuid
    OR user_id = current_setting('app.current_user_id', true)::uuid
  )
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
