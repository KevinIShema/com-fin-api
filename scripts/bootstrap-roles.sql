-- One-time bootstrap for the local dev Postgres instance. Run via
-- `npm run db:bootstrap-roles` (scripts/bootstrap-db-roles.ts), which connects using
-- DATABASE_MIGRATE_URL (the existing owner/migration role) and executes this file.
--
-- Roles used by this app (see .env / docs/architecture/multi-tenancy.md):
--   <migrate role, e.g. risco_db>  — owns all tables, runs `prisma migrate deploy`.
--     RLS does NOT apply to a table's owner by default, which is exactly why the
--     owner role must never be used to serve tenant-facing requests.
--   com_fin_app     — tenant-scoped runtime role used by the API. NOT an owner of
--                      any table, no BYPASSRLS — RLS policies apply to it in full.
--   platform_bypass — BYPASSRLS. Used exclusively by AuditLogRepository for
--                      platform-attributed audit writes (org_id IS NULL rows).
--                      Never used to serve a tenant-facing request.

DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'com_fin_app') THEN
    CREATE ROLE com_fin_app LOGIN PASSWORD 'com_fin_app_local_password';
  END IF;

  IF NOT EXISTS (SELECT FROM pg_catalog.pg_roles WHERE rolname = 'platform_bypass') THEN
    CREATE ROLE platform_bypass LOGIN PASSWORD 'platform_bypass_local_password' BYPASSRLS;
  END IF;
END
$$;

DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO com_fin_app, platform_bypass', current_database());
END
$$;

GRANT USAGE ON SCHEMA public TO com_fin_app, platform_bypass;

-- Applies to tables that already exist at bootstrap time (safe to re-run).
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO com_fin_app, platform_bypass;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO com_fin_app, platform_bypass;

-- Applies to tables created by the connecting (owner/migration) role going forward,
-- i.e. every future `prisma migrate deploy`.
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO com_fin_app, platform_bypass;
ALTER DEFAULT PRIVILEGES IN SCHEMA public
  GRANT USAGE, SELECT ON SEQUENCES TO com_fin_app, platform_bypass;
