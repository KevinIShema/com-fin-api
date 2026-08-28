-- Allows notification/notification_device to serve a user who has no
-- membership (or no org at all) yet — e.g. "you've been invited" delivered
-- before the invite is accepted, and push-token registration right after
-- registration, before any org is selected. Mirrors membership_invite's
-- established org-OR-user RLS shape (20260817160500), NULLIF-guarded from
-- the start this time rather than needing a follow-up fix.

-- ALTER TABLE ADD CONSTRAINT below validates existing rows on these
-- RLS-forced tables, which requires app.current_org_id to be set for the
-- duration of this migration — same preamble every migration touching an
-- already-RLS-forced table needs (see 20260817160500 and others).
SELECT set_config('app.current_org_id', gen_random_uuid()::text, true);

-- notification: org_id stays required (every notification still originates
-- from a specific org); membership_id becomes optional, alongside a new
-- optional user_id for the pre-membership case.
ALTER TABLE "notification" ALTER COLUMN "membership_id" DROP NOT NULL;
ALTER TABLE "notification" ADD COLUMN "user_id" UUID;
ALTER TABLE "notification" ADD CONSTRAINT "notification_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notification" ADD CONSTRAINT "notification_membership_or_user_check"
  CHECK ((membership_id IS NOT NULL AND user_id IS NULL) OR (membership_id IS NULL AND user_id IS NOT NULL));

CREATE INDEX "notification_user_id_created_at_idx" ON "notification"("user_id", "created_at");

DROP POLICY "tenant_isolation" ON "notification";
CREATE POLICY "tenant_isolation" ON "notification"
  USING (
    org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );

-- notification_device: a brand-new registrant has no org at all yet when
-- they first register a push token, not just no membership — org_id and
-- membership_id both become optional here, alongside the new user_id.
ALTER TABLE "notification_device" ALTER COLUMN "org_id" DROP NOT NULL;
ALTER TABLE "notification_device" ALTER COLUMN "membership_id" DROP NOT NULL;
ALTER TABLE "notification_device" ADD COLUMN "user_id" UUID;
ALTER TABLE "notification_device" ADD CONSTRAINT "notification_device_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "notification_device" ADD CONSTRAINT "notification_device_org_membership_or_user_check"
  CHECK (
    (org_id IS NOT NULL AND membership_id IS NOT NULL AND user_id IS NULL)
    OR (org_id IS NULL AND membership_id IS NULL AND user_id IS NOT NULL)
  );

CREATE UNIQUE INDEX "notification_device_user_id_expo_push_token_key" ON "notification_device"("user_id", "expo_push_token");

DROP POLICY "tenant_isolation" ON "notification_device";
CREATE POLICY "tenant_isolation" ON "notification_device"
  USING (
    org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (
    org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  );
