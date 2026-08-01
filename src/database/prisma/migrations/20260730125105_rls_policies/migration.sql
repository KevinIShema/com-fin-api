-- Row-Level Security: the actual multi-tenancy enforcement mechanism (see
-- docs/architecture/multi-tenancy.md). Fail-closed: current_setting(...) with
-- missing_ok=false (default) throws when app.current_org_id is unset, so an
-- unscoped query errors rather than silently returning all rows.
--
-- FORCE ROW LEVEL SECURITY (in addition to ENABLE) makes RLS apply even to the
-- table owner (the migration role) — defense-in-depth in case that role is ever
-- mistakenly used to serve a request. Has no effect on a superuser owner (always
-- exempt regardless of FORCE) or on platform_bypass (BYPASSRLS, always exempt).

ALTER TABLE "account" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "account"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "transaction" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "transaction" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "transaction"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "ledger_entry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "ledger_entry" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "ledger_entry"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "contribution_schedule" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "contribution_schedule" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "contribution_schedule"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "rotation_queue" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rotation_queue" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "rotation_queue"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "meeting" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "meeting" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "meeting"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "attendance" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "attendance" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "attendance"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "receipt" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "receipt" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "receipt"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "organisation_module" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "organisation_module" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "organisation_module"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "membership_invite" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membership_invite" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "membership_invite"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

ALTER TABLE "payment_claim" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "payment_claim" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "payment_claim"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

-- audit_log: org_id is the one nullable exception across all tenant tables. The
-- standard USING clause already correctly excludes NULL-org rows for ordinary
-- tenant sessions (NULL = x is never true in SQL), so no divergence is needed
-- there. platform_bypass (BYPASSRLS) skips RLS entirely and needs no policy.
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_log" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "audit_log"
  USING (org_id = current_setting('app.current_org_id')::uuid)
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);

-- membership: a SECOND permissive USING clause on top of the standard one. A
-- not-yet-org-scoped session (login/refresh, before any org is selected) can read
-- its OWN membership rows across every organisation via app.current_user_id,
-- without resorting to platform_bypass. This can only ever expose the caller's
-- own rows (scoped to user_id), never another user's, and WITH CHECK for
-- INSERT/UPDATE stays org_id-only — a session can never *write* into an org it
-- hasn't been granted, only read its own cross-org membership list.
--
-- NOTE the fail-closed behavior differs slightly here on purpose: both
-- current_setting() calls use missing_ok=true, so if NEITHER app.current_org_id
-- NOR app.current_user_id is set, the policy evaluates to false/false and SELECT
-- returns zero rows rather than throwing (as the other tables' policies do). This
-- is still fail-closed (access denied), just via an empty result instead of an
-- exception — a deliberate tradeoff for this table's dual-mode access pattern.
ALTER TABLE "membership" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "membership" FORCE ROW LEVEL SECURITY;
CREATE POLICY "tenant_isolation" ON "membership"
  USING (
    org_id = current_setting('app.current_org_id', true)::uuid
    OR user_id = current_setting('app.current_user_id', true)::uuid
  )
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
