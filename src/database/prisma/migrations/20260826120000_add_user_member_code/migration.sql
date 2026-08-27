-- Unique, human-typeable member code per user (independent of email/phone),
-- so a person can be invited into an org by ID without exposing contact info.
-- Nullable-then-backfill-then-NOT-NULL so this is safe against existing rows.

-- AddColumn
ALTER TABLE "user" ADD COLUMN "member_code" TEXT;

-- Backfill: alphabet excludes 0/O/1/I to stay unambiguous when read aloud or typed.
DO $$
DECLARE
  alphabet TEXT := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  rec RECORD;
  new_code TEXT;
BEGIN
  FOR rec IN SELECT id FROM "user" WHERE member_code IS NULL LOOP
    LOOP
      new_code := 'CF-' || (
        SELECT string_agg(substr(alphabet, (floor(random() * length(alphabet)))::int + 1, 1), '')
        FROM generate_series(1, 6)
      );
      EXIT WHEN NOT EXISTS (SELECT 1 FROM "user" WHERE member_code = new_code);
    END LOOP;
    UPDATE "user" SET member_code = new_code WHERE id = rec.id;
  END LOOP;
END $$;

ALTER TABLE "user" ALTER COLUMN "member_code" SET NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "user_member_code_key" ON "user"("member_code");
