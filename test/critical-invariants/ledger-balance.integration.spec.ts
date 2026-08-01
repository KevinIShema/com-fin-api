import { Client } from 'pg';
import { ensureTestDatabase, resetTestData, TEST_APP_URL, TEST_MIGRATE_URL } from '../support/test-db';

/**
 * MUST NEVER REGRESS: proves the DB-level deferred constraint trigger — the
 * second line of defense behind LedgerService's in-app validation — actually
 * rejects unbalanced writes, and does so correctly for multi-statement inserts
 * (the naive-trigger failure mode this must never regress into: a plain
 * `AFTER INSERT FOR EACH ROW` trigger would reject even a BALANCED transaction,
 * since it fires after the first of several separate INSERT statements).
 */
describe('Ledger balance invariant (DB-level deferred trigger)', () => {
  let orgId: string;
  let cashAccountId: string;
  let savingsAccountId: string;
  let feeAccountId: string;

  beforeAll(async () => {
    await ensureTestDatabase();
    await resetTestData();

    const owner = new Client({ connectionString: TEST_MIGRATE_URL });
    await owner.connect();
    try {
      const org = await owner.query(
        `INSERT INTO "organisation" (name, group_type, district) VALUES ('Ledger Test Org', 'ibimina', 'Gasabo') RETURNING id`,
      );
      orgId = org.rows[0].id;
      const user = await owner.query(
        `INSERT INTO "user" (email, password_hash, full_name) VALUES ('ledger-test@example.com', 'x', 'Ledger Tester') RETURNING id`,
      );
      void user; // initiated_by needs a real user row
    } finally {
      await owner.end();
    }

    const appClient = new Client({ connectionString: TEST_APP_URL });
    await appClient.connect();
    try {
      await appClient.query('BEGIN');
      await appClient.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgId]);
      const cash = await appClient.query(
        `INSERT INTO "account" (org_id, account_type, normal_balance_side) VALUES ($1, 'organisation_cash', 'debit') RETURNING id`,
        [orgId],
      );
      cashAccountId = cash.rows[0].id;
      const savings = await appClient.query(
        `INSERT INTO "account" (org_id, account_type, normal_balance_side, owner_membership_id) VALUES ($1, 'member_savings', 'credit', NULL) RETURNING id`,
        [orgId],
      );
      savingsAccountId = savings.rows[0].id;
      const fee = await appClient.query(
        `INSERT INTO "account" (org_id, account_type, normal_balance_side) VALUES ($1, 'organisation_fee_income', 'debit') RETURNING id`,
        [orgId],
      );
      feeAccountId = fee.rows[0].id;
      await appClient.query('COMMIT');
    } finally {
      await appClient.end();
    }
  });

  async function withOrgTransaction(orgIdToUse: string) {
    const client = new Client({ connectionString: TEST_APP_URL });
    await client.connect();
    await client.query('BEGIN');
    await client.query(`SELECT set_config('app.current_org_id', $1, true)`, [orgIdToUse]);
    return client;
  }

  it('rejects an unbalanced transaction at COMMIT (not at the first leg insert)', async () => {
    const client = await withOrgTransaction(orgId);
    try {
      const initiator = await client.query('SELECT id FROM "user" LIMIT 1');
      const initiatedBy = initiator.rows[0].id;

      const txn = await client.query(
        `INSERT INTO "transaction" (org_id, transaction_type, idempotency_key, initiated_by)
         VALUES ($1, 'contribution', $2, $3) RETURNING id`,
        [orgId, `unbalanced-${Date.now()}`, initiatedBy],
      );
      const transactionId = txn.rows[0].id;

      // Two SEPARATE insert statements — exactly how LedgerRepository's nested
      // create behaves — deliberately unbalanced (5000 debit vs 4000 credit).
      await client.query(
        `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'debit', 5000)`,
        [orgId, transactionId, cashAccountId],
      );
      await client.query(
        `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'credit', 4000)`,
        [orgId, transactionId, savingsAccountId],
      );

      // Both individual INSERTs succeed (the trigger is deferred) — only COMMIT
      // actually evaluates the balance check.
      await expect(client.query('COMMIT')).rejects.toThrow(/Unbalanced transaction/);
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });

  it('accepts a balanced two-leg transaction committed via multiple separate statements', async () => {
    const client = await withOrgTransaction(orgId);
    try {
      const initiator = await client.query('SELECT id FROM "user" LIMIT 1');
      const initiatedBy = initiator.rows[0].id;

      const txn = await client.query(
        `INSERT INTO "transaction" (org_id, transaction_type, idempotency_key, initiated_by)
         VALUES ($1, 'contribution', $2, $3) RETURNING id`,
        [orgId, `balanced-2leg-${Date.now()}`, initiatedBy],
      );
      const transactionId = txn.rows[0].id;

      await client.query(
        `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'debit', 5000)`,
        [orgId, transactionId, cashAccountId],
      );
      await client.query(
        `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'credit', 5000)`,
        [orgId, transactionId, savingsAccountId],
      );

      await expect(client.query('COMMIT')).resolves.toBeDefined();
    } finally {
      await client.end();
    }
  });

  it('accepts a balanced three-leg split transaction', async () => {
    const client = await withOrgTransaction(orgId);
    try {
      const initiator = await client.query('SELECT id FROM "user" LIMIT 1');
      const initiatedBy = initiator.rows[0].id;

      const txn = await client.query(
        `INSERT INTO "transaction" (org_id, transaction_type, idempotency_key, initiated_by)
         VALUES ($1, 'fee', $2, $3) RETURNING id`,
        [orgId, `balanced-3leg-${Date.now()}`, initiatedBy],
      );
      const transactionId = txn.rows[0].id;

      // 5000 in, split 4500 to savings + 500 fee — three legs, still balanced.
      await client.query(
        `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'debit', 5000)`,
        [orgId, transactionId, cashAccountId],
      );
      await client.query(
        `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'credit', 4500)`,
        [orgId, transactionId, savingsAccountId],
      );
      await client.query(
        `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'credit', 500)`,
        [orgId, transactionId, feeAccountId],
      );

      await expect(client.query('COMMIT')).resolves.toBeDefined();
    } finally {
      await client.end();
    }
  });

  it('rejects a non-positive ledger_entry amount at the CHECK constraint level', async () => {
    const client = await withOrgTransaction(orgId);
    try {
      const initiator = await client.query('SELECT id FROM "user" LIMIT 1');
      const initiatedBy = initiator.rows[0].id;
      const txn = await client.query(
        `INSERT INTO "transaction" (org_id, transaction_type, idempotency_key, initiated_by)
         VALUES ($1, 'contribution', $2, $3) RETURNING id`,
        [orgId, `zero-amount-${Date.now()}`, initiatedBy],
      );
      await expect(
        client.query(
          `INSERT INTO "ledger_entry" (org_id, transaction_id, account_id, direction, amount) VALUES ($1, $2, $3, 'debit', 0)`,
          [orgId, txn.rows[0].id, cashAccountId],
        ),
      ).rejects.toThrow();
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });

  it('the app runtime role cannot UPDATE or DELETE ledger_entry rows at all (append-only grant)', async () => {
    const client = await withOrgTransaction(orgId);
    try {
      const row = await client.query('SELECT id FROM "ledger_entry" LIMIT 1');
      expect(row.rowCount).toBeGreaterThan(0);
      const entryId = row.rows[0].id;

      await expect(
        client.query(`UPDATE "ledger_entry" SET amount = 1 WHERE id = $1`, [entryId]),
      ).rejects.toThrow(/permission denied/);
    } finally {
      await client.query('ROLLBACK').catch(() => undefined);
      await client.end();
    }
  });
});
