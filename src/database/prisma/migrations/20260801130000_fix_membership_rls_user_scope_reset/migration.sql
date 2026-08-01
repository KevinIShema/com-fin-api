-- Fixes a latent bug in the `membership` RLS policy's second permissive clause
-- (added in 20260730125105_rls_policies for TenantContextService.withUserScope()).
--
-- Root cause: Postgres does not reset a CUSTOM/placeholder GUC (like
-- app.current_user_id) to a truly "unset" state after a transaction-local
-- `set_config(name, value, true)` ends when the connection is reused from a
-- pool — it resets to an EMPTY STRING, not NULL. current_setting(name, true)
-- ("missing_ok") then returns '' instead of NULL on that reused connection.
-- Casting ''::uuid throws (Postgres error 22P02), instead of NULL::uuid, which
-- evaluates safely to NULL/false in a WHERE clause.
--
-- Effect before this fix: ANY session that had ever called
-- TenantContextService.withUserScope() (i.e. every login/refresh/
-- select-organisation/switch-organisation, and PlatformUsersService.
-- listMemberships()) would leave that empty string behind on its pooled
-- connection. The NEXT unrelated request that reused the same connection for an
-- ordinary org-scoped `membership` query (via withOrgScope()) would then fail
-- with "invalid input syntax for type uuid: \"\"" — not a data-exposure bug
-- (it fails closed, as an error rather than a leak), but a real availability
-- bug that could affect any authenticated session, not just newly-added code.
--
-- Fix: wrap the second clause's current_setting() call in NULLIF(..., '') so an
-- empty string is coerced to NULL before the ::uuid cast, matching the intended
-- "not set" semantics. The first clause (org_id) is unaffected — it already
-- relies on the same current_setting(..., true) idiom but is written without
-- this guard because withOrgScope() always sets a real value immediately before
-- any RLS-protected query runs in that transaction, so it was never left in a
-- stale reset state the way current_user_id can be.

DROP POLICY "tenant_isolation" ON "membership";

CREATE POLICY "tenant_isolation" ON "membership"
  USING (
    org_id = current_setting('app.current_org_id', true)::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
