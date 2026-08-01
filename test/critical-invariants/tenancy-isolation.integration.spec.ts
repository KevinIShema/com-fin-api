import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { ensureTestDatabase, resetTestData, TEST_APP_URL, TEST_MIGRATE_URL } from '../support/test-db';

/**
 * MUST NEVER REGRESS: proves Postgres RLS — not application-layer `WHERE org_id=`
 * filtering — is what enforces tenant isolation. Uses the raw `pg` client (not
 * Prisma) so there is no possibility of the ORM "helpfully" adding a filter that
 * would mask a broken policy; this is as close to "a crafted query" as it gets.
 */
describe('Multi-tenancy isolation (RLS)', () => {
  let orgAId: string;
  let orgBId: string;
  let orgAAccountId: string;
  let orgBAccountId: string;

  beforeAll(async () => {
    await ensureTestDatabase();
    await resetTestData();

    const owner = new Client({ connectionString: TEST_MIGRATE_URL });
    await owner.connect();
    try {
      const orgA = await owner.query(
        `INSERT INTO "organisation" (name, group_type, district) VALUES ($1, 'ibimina', 'Gasabo') RETURNING id`,
        ['Org A'],
      );
      const orgB = await owner.query(
        `INSERT INTO "organisation" (name, group_type, district) VALUES ($1, 'ibimina', 'Gasabo') RETURNING id`,
        ['Org B'],
      );
      orgAId = orgA.rows[0].id;
      orgBId = orgB.rows[0].id;
    } finally {
      await owner.end();
    }

    // Seed each org's own account row using the ordinary app-role connection,
    // scoped to that org — exactly how the real app creates tenant rows.
    const appClient = new Client({ connectionString: TEST_APP_URL });
    await appClient.connect();
    try {
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgAId]);
      const acctA = await appClient.query(
        `INSERT INTO "account" (org_id, account_type, normal_balance_side) VALUES ($1, 'organisation_cash', 'debit') RETURNING id`,
        [orgAId],
      );
      orgAAccountId = acctA.rows[0].id;
      await appClient.query('COMMIT');

      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgBId]);
      const acctB = await appClient.query(
        `INSERT INTO "account" (org_id, account_type, normal_balance_side) VALUES ($1, 'organisation_cash', 'debit') RETURNING id`,
        [orgBId],
      );
      orgBAccountId = acctB.rows[0].id;
      await appClient.query('COMMIT');
    } finally {
      await appClient.end();
    }
  });

  it('lets a session scoped to Org A read its own row', async () => {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgAId]);
      const result = await client.query('SELECT * FROM "account" WHERE id = $1', [orgAAccountId]);
      expect(result.rowCount).toBe(1);
      await client.query('COMMIT');
    } finally {
      await client.end();
    }
  });

  it('blocks a session scoped to Org A from reading Org B\'s row via a filtered query', async () => {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgAId]);
      const result = await client.query('SELECT * FROM "account" WHERE org_id = $1', [orgBId]);
      expect(result.rowCount).toBe(0);
      await client.query('COMMIT');
    } finally {
      await client.end();
    }
  });

  it('blocks a session scoped to Org A from reading Org B\'s row EVEN BY ITS EXACT KNOWN ID — the crafted-query case', async () => {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgAId]);
      // No org_id filter at all — an attacker who somehow learned Org B's account
      // id tries to fetch it directly. RLS, not app-layer filtering, must block this.
      const result = await client.query('SELECT * FROM "account" WHERE id = $1', [orgBAccountId]);
      expect(result.rowCount).toBe(0);
      await client.query('COMMIT');
    } finally {
      await client.end();
    }
  });

  it('blocks writes into an org the session is not scoped to (WITH CHECK)', async () => {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgAId]);
      await expect(
        client.query(
          `INSERT INTO "account" (org_id, account_type, normal_balance_side) VALUES ($1, 'organisation_cash', 'debit')`,
          [orgBId],
        ),
      ).rejects.toThrow();
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });

  it('fails closed when no org context is set at all, rather than returning every row', async () => {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      // Deliberately no set_config call at all.
      await expect(client.query('SELECT * FROM "account"')).rejects.toThrow();
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });

  it('lets a not-yet-org-scoped session read its OWN membership rows across orgs via app.current_user_id, but never another user\'s', async () => {
    const owner = new Client({ connectionString: TEST_MIGRATE_URL });
    await owner.connect();
    let userAId: string;
    let userBId: string;
    let roleId: string;
    try {
      const role = await owner.query(
        `INSERT INTO "role" (scope, key, name) VALUES ('organisation', $1, 'Member') RETURNING id`,
        [`member_${randomUUID()}`],
      );
      roleId = role.rows[0].id;
      const userA = await owner.query(
        `INSERT INTO "user" (email, password_hash, full_name) VALUES ($1, 'x', 'User A') RETURNING id`,
        [`a-${randomUUID()}@example.com`],
      );
      userAId = userA.rows[0].id;
      const userB = await owner.query(
        `INSERT INTO "user" (email, password_hash, full_name) VALUES ($1, 'x', 'User B') RETURNING id`,
        [`b-${randomUUID()}@example.com`],
      );
      userBId = userB.rows[0].id;
    } finally {
      await owner.end();
    }

    const appClient = new Client({ connectionString: TEST_APP_URL });
    await appClient.connect();
    try {
      // Create User A's membership in Org A and Org B (two orgs, one user).
      for (const orgId of [orgAId, orgBId]) {
        await appClient.query('BEGIN');
        await appClient.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgId]);
        await appClient.query(
          `INSERT INTO "membership" (org_id, user_id, role_id) VALUES ($1, $2, $3)`,
          [orgId, userAId, roleId],
        );
        await appClient.query('COMMIT');
      }

      // User B has no memberships at all.
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_user_id', $1, true)`, [userAId]);
      const asUserA = await appClient.query('SELECT org_id FROM "membership" WHERE user_id = $1', [userAId]);
      expect(asUserA.rowCount).toBe(2);
      await appClient.query('COMMIT');

      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_user_id', $1, true)`, [userBId]);
      // User B's session must not see User A's rows, even when explicitly querying by User A's id.
      const asUserBQueryingForA = await appClient.query('SELECT org_id FROM "membership" WHERE user_id = $1', [userAId]);
      expect(asUserBQueryingForA.rowCount).toBe(0);
      await appClient.query('COMMIT');
    } finally {
      await appClient.end();
    }
  });

  /**
   * MUST NEVER REGRESS: migrations 20260801130000/20260801130500 fixed a latent
   * bug where `membership`'s dual-clause policy would throw
   * "invalid input syntax for type uuid: \"\"" instead of evaluating a clause as
   * false, whenever a connection reused from the pool had previously run a
   * transaction that locally `set_config`'d the OTHER session variable (e.g. a
   * login via withUserScope(), followed by an ordinary org-scoped request via
   * withOrgScope() reusing the same connection — or vice versa). This is exactly
   * what happens in real usage: PrismaService's connection pool is reused across
   * requests, and login/refresh/select-organisation all call withUserScope().
   * Reproduced here with ONE client reusing the SAME connection across two
   * sequential transactions, which a fresh-connection-per-test style would never
   * catch (Postgres only resets a transaction-local custom GUC to '' — not
   * NULL/unset — once that connection has touched it at all).
   */
  it('does not throw when a withUserScope transaction is immediately followed by a withOrgScope transaction on the same connection', async () => {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [randomUUID()]);
      await client.query('SELECT * FROM "membership" WHERE user_id = $1', [randomUUID()]);
      await client.query('COMMIT');

      // Same connection, new transaction — never sets app.current_user_id at all.
      // Before the fix, current_setting('app.current_user_id', true) here would
      // read back '' (leftover from the transaction above) instead of NULL, and
      // ''::uuid would throw.
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgAId]);
      // The invariant under test is "this query resolves instead of throwing
      // 22P02" — other tests in this file may have already inserted real
      // membership rows for orgAId, so this deliberately doesn't assert an
      // exact count, only that the query completed.
      const result = await client.query('SELECT * FROM "membership" WHERE org_id = $1', [orgAId]);
      expect(Array.isArray(result.rows)).toBe(true);
      await client.query('COMMIT');
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });

  it('does not throw when a withOrgScope transaction is immediately followed by a withUserScope transaction on the same connection', async () => {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    try {
      await client.query('BEGIN');
      await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgAId]);
      await client.query('SELECT * FROM "membership" WHERE org_id = $1', [orgAId]);
      await client.query('COMMIT');

      // Same connection, new transaction — never sets app.current_org_id at all.
      await client.query('BEGIN');
      const someUserId = randomUUID();
      await client.query(`SELECT set_config('app.current_user_id', $1, true)`, [someUserId]);
      const result = await client.query('SELECT * FROM "membership" WHERE user_id = $1', [someUserId]);
      expect(result.rowCount).toBe(0);
      await client.query('COMMIT');
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });
});
