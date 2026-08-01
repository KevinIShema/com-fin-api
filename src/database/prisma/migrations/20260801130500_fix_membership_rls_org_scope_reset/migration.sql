-- Follow-up to 20260801130000_fix_membership_rls_user_scope_reset, which only
-- NULLIF-guarded the policy's SECOND clause (current_user_id). The same defect
-- is symmetric on the FIRST clause (current_org_id): a connection that
-- previously ran TenantContextService.withOrgScope() leaves app.current_org_id
-- reset to '' (not NULL) once that transaction ends, on a reused pooled
-- connection. A LATER transaction on that same connection that never sets
-- app.current_org_id at all — e.g. TenantContextService.withUserScope(), used by
-- every login/refresh/select-organisation/switch-organisation call — then hits
-- current_setting('app.current_org_id', true) = '' and ''::uuid throws, exactly
-- as with the current_user_id clause. Guard it the same way.
--
-- WITH CHECK intentionally keeps the un-guarded, non-missing_ok form: a write
-- must always happen inside a real withOrgScope() transaction (fail loudly if
-- app.current_org_id is genuinely unset), never silently no-op via NULLIF.

DROP POLICY "tenant_isolation" ON "membership";

CREATE POLICY "tenant_isolation" ON "membership"
  USING (
    org_id = NULLIF(current_setting('app.current_org_id', true), '')::uuid
    OR user_id = NULLIF(current_setting('app.current_user_id', true), '')::uuid
  )
  WITH CHECK (org_id = current_setting('app.current_org_id')::uuid);
