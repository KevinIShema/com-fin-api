-- Brings `organisation_staff` to the same shape as `membership` for
-- joined/left tracking (status already allows 'left' via the CHECK constraint
-- added in the previous migration) — keeps the two tables structurally
-- parallel, which the application layer relies on when merging them into one
-- combined org roster view.
ALTER TABLE "organisation_staff" ADD COLUMN "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "organisation_staff" ADD COLUMN "left_at" TIMESTAMPTZ(6);

-- Backfill: existing rows' joined_at should reflect when they actually
-- started, not "now" (the column default only applies to future inserts).
UPDATE "organisation_staff" SET "joined_at" = "created_at";
