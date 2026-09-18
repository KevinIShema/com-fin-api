-- Add unique, 10-digit standardized account number to each account.
-- Nullable-then-backfill-then-NOT-NULL so this is safe against existing rows.

-- Step 1: Add column as nullable
ALTER TABLE "account" ADD COLUMN "account_number" VARCHAR(20);

-- Step 2: Backfill existing rows with valid 10-digit account numbers with Luhn check digit
DO $$
DECLARE
  rec RECORD;
  prefix TEXT;
  random_part TEXT;
  payload TEXT;
  new_acc TEXT;
  luhn_sum INT;
  d INT;
  check_digit INT;
  i INT;
BEGIN
  FOR rec IN SELECT id, account_type FROM "account" WHERE account_number IS NULL LOOP
    LOOP
      IF rec.account_type = 'member_savings' THEN prefix := '10';
      ELSIF rec.account_type = 'member_loan' THEN prefix := '20';
      ELSIF rec.account_type = 'rotation_pool' THEN prefix := '30';
      ELSIF rec.account_type = 'organisation_cash' THEN prefix := '40';
      ELSIF rec.account_type = 'organisation_fee_income' THEN prefix := '50';
      ELSE prefix := '99';
      END IF;

      random_part := (floor(random() * 9000000 + 1000000))::text;
      payload := prefix || random_part;

      luhn_sum := 0;
      FOR i IN 1..length(payload) LOOP
        d := (substring(payload from i for 1))::int;
        IF i % 2 = 1 THEN
          d := d * 2;
          IF d > 9 THEN
            d := d - 9;
          END IF;
        END IF;
        luhn_sum := luhn_sum + d;
      END LOOP;

      check_digit := (10 - (luhn_sum % 10)) % 10;
      new_acc := payload || check_digit::text;

      EXIT WHEN NOT EXISTS (SELECT 1 FROM "account" WHERE account_number = new_acc);
    END LOOP;

    UPDATE "account" SET account_number = new_acc WHERE id = rec.id;
  END LOOP;
END $$;

-- Step 3: Enforce NOT NULL
ALTER TABLE "account" ALTER COLUMN "account_number" SET NOT NULL;

-- Step 4: Create unique index
CREATE UNIQUE INDEX "account_account_number_key" ON "account"("account_number");
