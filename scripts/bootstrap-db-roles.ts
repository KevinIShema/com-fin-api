/* eslint-disable no-console */
import 'dotenv/config';
import { readFileSync } from 'fs';
import { join } from 'path';
import { Client } from 'pg';

/**
 * One-time local dev setup: connects as the migration/owner role
 * (DATABASE_MIGRATE_URL) and creates the com_fin_app / platform_bypass roles this
 * app relies on (see scripts/bootstrap-roles.sql). Idempotent — safe to re-run.
 */
async function main(): Promise<void> {
  const migrateUrl = process.env.DATABASE_MIGRATE_URL;
  if (!migrateUrl) {
    throw new Error('DATABASE_MIGRATE_URL is not set — check your .env');
  }

  const sql = readFileSync(join(__dirname, 'bootstrap-roles.sql'), 'utf-8');
  const client = new Client({ connectionString: migrateUrl });

  await client.connect();
  try {
    await client.query(sql);
    console.log('Bootstrapped com_fin_app and platform_bypass roles successfully.');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('Failed to bootstrap DB roles:', err);
  process.exit(1);
});
