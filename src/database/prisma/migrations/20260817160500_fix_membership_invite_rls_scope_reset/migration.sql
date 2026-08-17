-- 20260817160000_pending_membership_invites copied membership_invite's
-- tenant_isolation policy from the ORIGINAL (buggy) 20260730125105 version of
-- the "membership" table's policy, missing the NULLIF(..., '') guards added
-- afterward in 20260801130000/20260801130500_fix_membership_rls_*_scope_reset.
-- Same root cause: a reused pooled connection resets app.current_org_id /
-- app.current_user_id to '' (not NULL), and ''::uuid throws (22P02) instead of
-- evaluating to NULL/false. Apply the same fix here, matching membership's
-- final policy shape exactly.
DROP POLICY "tenant_isolation" ON "membership_invite";

CREATE POLICY "tenant_isolation" ON "membership_invite"
  USING (
    org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
