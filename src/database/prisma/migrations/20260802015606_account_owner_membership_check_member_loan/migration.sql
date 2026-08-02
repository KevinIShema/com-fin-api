-- account_owner_membership_required_check (checks_and_partial_indexes) was
-- written before member_loan existed — it only permitted a non-null
-- owner_membership_id for 'member_savings'. member_loan is exactly the same
-- shape (an account owned by one specific membership, not the org), so it
-- needs the same allowance. Widen the account-type-owns-a-membership side of
-- the constraint rather than special-casing member_loan separately.
ALTER TABLE "account" DROP CONSTRAINT "account_owner_membership_required_check";
ALTER TABLE "account"
  ADD CONSTRAINT "account_owner_membership_required_check" CHECK (
    (account_type IN ('member_savings', 'member_loan') AND owner_membership_id IS NOT NULL)
    OR (account_type NOT IN ('member_savings', 'member_loan') AND owner_membership_id IS NULL)
  );
