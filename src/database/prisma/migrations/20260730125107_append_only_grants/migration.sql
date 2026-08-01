-- Append-only tables (transaction, ledger_entry, audit_log) get no UPDATE/DELETE
-- grant for the application roles at all — the DB itself refuses the operation,
-- not just application code choosing not to attempt it. This runs AFTER
-- scripts/bootstrap-roles.sql (which grants broad SELECT/INSERT/UPDATE/DELETE on
-- all tables to com_fin_app and platform_bypass) — safe/idempotent to re-run.
--
-- If the roles don't exist yet (fresh environment where bootstrap-roles.sql hasn't
-- run), these REVOKEs are no-ops in Postgres (revoking a privilege a role never
-- had is not an error) — but `npm run db:bootstrap-roles` should still run BEFORE
-- migrations in the normal setup order so the roles exist to begin with.
DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'com_fin_app') THEN
    REVOKE UPDATE, DELETE ON "transaction", "ledger_entry", "audit_log" FROM com_fin_app;
  END IF;
  IF EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'platform_bypass') THEN
    REVOKE UPDATE, DELETE ON "transaction", "ledger_entry", "audit_log" FROM platform_bypass;
  END IF;
END
$$;
