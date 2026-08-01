import 'dotenv/config';
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Client } from 'pg';

/**
 * Integration tests run against a DEDICATED database on the same local Postgres
 * instance used for dev (see .env) — not testcontainers. Docker Desktop's daemon
 * isn't running in this environment, and the user's workflow is a local Postgres
 * install; this keeps the test suite runnable without that dependency while still
 * exercising the real RLS policies/triggers (which cannot be mocked). Swap this
 * for testcontainers later if CI needs fully-isolated, parallel test runs.
 */
const REPO_ROOT = join(__dirname, '..', '..');
const TEST_DB_NAME = 'risco_db_test';

function withDatabase(url: string, dbName: string): string {
  const parsed = new URL(url);
  parsed.pathname = `/${dbName}`;
  return parsed.toString();
}

const MIGRATE_URL = process.env.DATABASE_MIGRATE_URL!;
const APP_URL = process.env.DATABASE_URL!;
const PLATFORM_BYPASS_URL = process.env.DATABASE_PLATFORM_BYPASS_URL!;

const MAINTENANCE_URL = withDatabase(MIGRATE_URL, 'postgres');
export const TEST_MIGRATE_URL = withDatabase(MIGRATE_URL, TEST_DB_NAME);
export const TEST_APP_URL = withDatabase(APP_URL, TEST_DB_NAME);
export const TEST_PLATFORM_BYPASS_URL = withDatabase(PLATFORM_BYPASS_URL, TEST_DB_NAME);

let provisioned = false;

/** Idempotent: creates the test DB (if missing), applies all migrations, and grants the app/platform_bypass roles. */
export async function ensureTestDatabase(): Promise<void> {
  if (provisioned) return;

  const adminClient = new Client({ connectionString: MAINTENANCE_URL });
  await adminClient.connect();
  try {
    const exists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [TEST_DB_NAME]);
    if (exists.rowCount === 0) {
      await adminClient.query(`CREATE DATABASE "${TEST_DB_NAME}"`);
    }
  } finally {
    await adminClient.end();
  }

  execSync('npx prisma migrate deploy --schema src/database/prisma/schema.prisma', {
    cwd: REPO_ROOT,
    env: { ...process.env, DATABASE_MIGRATE_URL: TEST_MIGRATE_URL },
    stdio: 'pipe',
  });

  const ownerClient = new Client({ connectionString: TEST_MIGRATE_URL });
  await ownerClient.connect();
  try {
    const sql = readFileSync(join(REPO_ROOT, 'scripts', 'bootstrap-roles.sql'), 'utf-8');
    await ownerClient.query(sql);
  } finally {
    await ownerClient.end();
  }

  provisioned = true;
}

/** Truncates every tenant table between tests without re-provisioning the schema. */
export async function resetTestData(): Promise<void> {
  const client = new Client({ connectionString: TEST_MIGRATE_URL });
  await client.connect();
  try {
    await client.query(`
      TRUNCATE TABLE
        "payment_claim", "membership_invite", "receipt", "attendance", "meeting",
        "rotation_queue", "contribution_schedule", "ledger_entry", "transaction",
        "account", "audit_log", "organisation_module", "membership",
        "organisation", "role_permission", "permission", "role", "user"
      CASCADE;
    `);
  } finally {
    await client.end();
  }
}
