import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { INestApplicationContext } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { ConfigModule } from '../../src/config/config.module';
import { PrismaModule } from '../../src/common/prisma/prisma.module';
import { TenancyModule } from '../../src/common/tenancy/tenancy.module';
import { TenantContextService } from '../../src/common/tenancy/tenant-context.service';
import { AuditModule } from '../../src/common/audit/audit.module';
import { AuditLogRepository } from '../../src/common/audit/audit-log.repository';
import { ensureTestDatabase, resetTestData, TEST_APP_URL, TEST_MIGRATE_URL, TEST_PLATFORM_BYPASS_URL } from '../support/test-db';

/**
 * MUST NEVER REGRESS: the audit hash chain is per-organisation (see
 * schema.prisma AuditLog comment for why a global chain is incompatible with
 * RLS). Concurrent writers of the SAME org's chain must still produce one valid,
 * unforked, linearly-linked sequence — proving the pg_advisory_xact_lock
 * serialization in AuditLogRepository actually works under real concurrency, not
 * just in a single-threaded unit test of the hashing function alone.
 */
describe('Audit hash-chain concurrency (per-org)', () => {
  let orgId: string;
  let moduleRef: INestApplicationContext;
  let auditLogRepository: AuditLogRepository;
  let tenantContext: TenantContextService;

  beforeAll(async () => {
    process.env.DATABASE_URL = TEST_APP_URL;
    process.env.DATABASE_MIGRATE_URL = TEST_MIGRATE_URL;
    process.env.DATABASE_PLATFORM_BYPASS_URL = TEST_PLATFORM_BYPASS_URL;

    await ensureTestDatabase();
    await resetTestData();

    const owner = new Client({ connectionString: process.env.DATABASE_MIGRATE_URL });
    await owner.connect();
    try {
      const org = await owner.query(
        `INSERT INTO "organisation" (name, group_type, district) VALUES ('Audit Chain Org', 'ibimina', 'Gasabo') RETURNING id`,
      );
      orgId = org.rows[0].id;
    } finally {
      await owner.end();
    }

    const testModule = await Test.createTestingModule({
      imports: [ConfigModule, PrismaModule, TenancyModule, AuditModule],
    }).compile();
    moduleRef = await testModule.init();

    auditLogRepository = moduleRef.get(AuditLogRepository);
    tenantContext = moduleRef.get(TenantContextService);
  });

  afterAll(async () => {
    await moduleRef?.close();
  });

  it('produces a single valid unforked chain under N concurrent writers for the same org', async () => {
    const CONCURRENT_WRITES = 15;

    await Promise.all(
      Array.from({ length: CONCURRENT_WRITES }, (_, i) =>
        tenantContext.withOrgScope(orgId, (tx) =>
          tenantContext.run(
            { orgId, userId: 'system', membershipId: 'system', roleKey: 'system', requestId: `req-${i}`, tx },
            () =>
              auditLogRepository.writeTenantScoped(orgId, {
                actorUserId: null,
                action: 'test.concurrent_write',
                subjectType: 'Test',
                subjectId: randomUUID(),
                metadata: { i },
              }),
          ),
        ),
      ),
    );

    const owner = new Client({ connectionString: process.env.DATABASE_MIGRATE_URL });
    await owner.connect();
    let rows: { hash: string; prev_hash: string | null; chain_seq: string }[];
    try {
      const result = await owner.query(
        `SELECT hash, prev_hash, chain_seq FROM "audit_log" WHERE org_id = $1 ORDER BY chain_seq ASC`,
        [orgId],
      );
      rows = result.rows;
    } finally {
      await owner.end();
    }

    expect(rows).toHaveLength(CONCURRENT_WRITES);

    // The chain must be a single linear sequence: row[0].prev_hash is null (genesis),
    // and every subsequent row's prev_hash equals the immediately preceding row's hash.
    expect(rows[0].prev_hash).toBeNull();
    for (let i = 1; i < rows.length; i++) {
      expect(rows[i].prev_hash).toBe(rows[i - 1].hash);
    }

    // No two rows share a hash or a prev_hash — proves there's no fork (two writers
    // both reading the same "latest" and both appending from it).
    expect(new Set(rows.map((r) => r.hash)).size).toBe(CONCURRENT_WRITES);
    expect(new Set(rows.map((r) => r.prev_hash ?? 'GENESIS')).size).toBe(CONCURRENT_WRITES);
  });

  it('keeps a separate chain per organisation (a second org\'s writes never interleave into the first)', async () => {
    const owner = new Client({ connectionString: process.env.DATABASE_MIGRATE_URL });
    await owner.connect();
    let secondOrgId: string;
    try {
      const org = await owner.query(
        `INSERT INTO "organisation" (name, group_type, district) VALUES ('Second Audit Org', 'ibimina', 'Gasabo') RETURNING id`,
      );
      secondOrgId = org.rows[0].id;
    } finally {
      await owner.end();
    }

    await tenantContext.withOrgScope(secondOrgId, (tx) =>
      tenantContext.run(
        { orgId: secondOrgId, userId: 'system', membershipId: 'system', roleKey: 'system', requestId: 'req-second-org', tx },
        () =>
          auditLogRepository.writeTenantScoped(secondOrgId, {
            actorUserId: null,
            action: 'test.second_org_write',
            subjectType: 'Test',
            subjectId: randomUUID(),
          }),
      ),
    );

    const check = new Client({ connectionString: process.env.DATABASE_MIGRATE_URL });
    await check.connect();
    try {
      const secondOrgRows = await check.query(`SELECT prev_hash FROM "audit_log" WHERE org_id = $1`, [secondOrgId]);
      expect(secondOrgRows.rows[0].prev_hash).toBeNull(); // genesis of its OWN chain, unaffected by org 1's 15 prior writes
    } finally {
      await check.end();
    }
  });
});
