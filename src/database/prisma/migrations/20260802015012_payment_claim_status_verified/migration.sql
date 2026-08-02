-- The original payment_claim_status_check (checks_and_partial_indexes) allowed
-- ('pending','confirmed','rejected') — written before this feature had any real
-- caller. The actual API contract PendingContributionsModule implements (the
-- OpenAPI snapshot com-fin-admin's generated SDK already consumes) uses
-- 'verified', not 'confirmed', for the same state. Nothing ever wrote
-- 'confirmed' (the feature was unbuilt until now), so this is a safe rename,
-- not a data migration.
ALTER TABLE "payment_claim" DROP CONSTRAINT "payment_claim_status_check";
ALTER TABLE "payment_claim"
  ADD CONSTRAINT "payment_claim_status_check" CHECK (status IN ('pending','verified','rejected'));
