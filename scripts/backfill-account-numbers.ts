/* eslint-disable no-console */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { generateAccountNumber } from '../src/common/identity/account-number';
import type { AccountType } from '../src/modules/ledger/domain/ledger.types';

const prisma = new PrismaClient({
  datasources: { db: { url: process.env.DATABASE_MIGRATE_URL } },
});

async function main(): Promise<void> {
  console.log('Checking for accounts needing account number backfill...');

  // Query raw in case schema requires accountNumber
  const accountsWithoutNumber: Array<{ id: string; account_type: string }> =
    await prisma.$queryRawUnsafe(
      `SELECT id, account_type FROM "account" WHERE account_number IS NULL OR account_number = ''`,
    );

  if (accountsWithoutNumber.length === 0) {
    console.log('All accounts already have valid account numbers! No backfill needed.');
    return;
  }

  console.log(`Found ${accountsWithoutNumber.length} accounts to backfill.`);

  let successCount = 0;
  for (const account of accountsWithoutNumber) {
    let updated = false;
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidateNumber = generateAccountNumber(account.account_type as AccountType);
      try {
        await prisma.$executeRawUnsafe(
          `UPDATE "account" SET account_number = $1 WHERE id = $2::uuid`,
          candidateNumber,
          account.id,
        );
        updated = true;
        successCount++;
        break;
      } catch (err: any) {
        if (err?.code === '23505') {
          // unique constraint violation on account_number, retry
          continue;
        }
        throw err;
      }
    }
    if (!updated) {
      console.error(`Failed to allocate account number for account ${account.id} after 10 attempts.`);
    }
  }

  console.log(`Successfully backfilled ${successCount}/${accountsWithoutNumber.length} accounts.`);
}

main()
  .catch((err) => {
    console.error('Error during account number backfill:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
