-- Cross-column / enum CHECK constraints Prisma cannot express declaratively.
-- Enum-like columns are Prisma `String` on purpose (see schema.prisma header).

-- platform tables
ALTER TABLE "user"
  ADD CONSTRAINT "user_email_or_phone_required" CHECK (email IS NOT NULL OR phone IS NOT NULL),
  ADD CONSTRAINT "user_preferred_language_check" CHECK (preferred_language IN ('en','rw')),
  ADD CONSTRAINT "user_status_check" CHECK (status IN ('active','suspended','deactivated'));

ALTER TABLE "organisation"
  ADD CONSTRAINT "organisation_group_type_check" CHECK (group_type IN ('ibimina','savings_group','cooperative','church_group','other')),
  ADD CONSTRAINT "organisation_default_language_check" CHECK (default_language IN ('en','rw')),
  ADD CONSTRAINT "organisation_status_check" CHECK (status IN ('pending','active','suspended','archived'));

ALTER TABLE "role"
  ADD CONSTRAINT "role_scope_check" CHECK (scope IN ('platform','organisation'));

-- tenant tables
ALTER TABLE "membership"
  ADD CONSTRAINT "membership_status_check" CHECK (status IN ('active','suspended','left'));

ALTER TABLE "account"
  ADD CONSTRAINT "account_type_check" CHECK (account_type IN ('member_savings','rotation_pool','organisation_cash','organisation_fee_income')),
  ADD CONSTRAINT "account_normal_balance_side_check" CHECK (normal_balance_side IN ('debit','credit')),
  ADD CONSTRAINT "account_status_check" CHECK (status IN ('active','closed')),
  ADD CONSTRAINT "account_owner_membership_required_check" CHECK (
    (account_type = 'member_savings' AND owner_membership_id IS NOT NULL)
    OR (account_type <> 'member_savings' AND owner_membership_id IS NULL)
  );

ALTER TABLE "transaction"
  ADD CONSTRAINT "transaction_type_check" CHECK (transaction_type IN ('contribution','rotation_payout','fee','correction','manual_adjustment'));

ALTER TABLE "ledger_entry"
  ADD CONSTRAINT "ledger_entry_direction_check" CHECK (direction IN ('debit','credit')),
  ADD CONSTRAINT "ledger_entry_amount_positive_check" CHECK (amount > 0);

ALTER TABLE "contribution_schedule"
  ADD CONSTRAINT "contribution_schedule_frequency_check" CHECK (frequency IN ('weekly','biweekly','monthly')),
  ADD CONSTRAINT "contribution_schedule_amount_expected_positive_check" CHECK (amount_expected > 0),
  ADD CONSTRAINT "contribution_schedule_status_check" CHECK (status IN ('active','completed','cancelled'));

-- rotation_queue: extended status enum (pending/paused/skipped/paid_out/replaced) —
-- see schema.prisma RotationQueue doc comment for rationale.
ALTER TABLE "rotation_queue"
  ADD CONSTRAINT "rotation_queue_position_positive_check" CHECK (position > 0),
  ADD CONSTRAINT "rotation_queue_status_check" CHECK (status IN ('pending','paused','skipped','paid_out','replaced'));

-- Exactly one "live" (pending/paused) row per position within a schedule at a time.
-- This is a conditional/partial unique index — cannot be expressed in schema.prisma.
CREATE UNIQUE INDEX "rotation_queue_one_live_slot" ON "rotation_queue" (org_id, contribution_schedule_id, position)
  WHERE contribution_schedule_id IS NOT NULL AND status IN ('pending','paused');

ALTER TABLE "meeting"
  ADD CONSTRAINT "meeting_status_check" CHECK (status IN ('scheduled','completed','cancelled'));

ALTER TABLE "attendance"
  ADD CONSTRAINT "attendance_status_check" CHECK (status IN ('present','absent','excused'));

ALTER TABLE "receipt"
  ADD CONSTRAINT "receipt_type_check" CHECK (receipt_type IN ('transaction_receipt','statement')),
  ADD CONSTRAINT "receipt_transaction_id_required_check" CHECK (
    (receipt_type = 'transaction_receipt' AND transaction_id IS NOT NULL)
    OR (receipt_type = 'statement')
  );

-- membership_invite (additive, not in docs)
ALTER TABLE "membership_invite"
  ADD CONSTRAINT "membership_invite_contact_required_check" CHECK (contact_email IS NOT NULL OR contact_phone IS NOT NULL),
  ADD CONSTRAINT "membership_invite_status_check" CHECK (status IN ('pending','accepted','expired','revoked'));

-- payment_claim (additive, not in docs)
ALTER TABLE "payment_claim"
  ADD CONSTRAINT "payment_claim_amount_positive_check" CHECK (claimed_amount > 0),
  ADD CONSTRAINT "payment_claim_status_check" CHECK (status IN ('pending','confirmed','rejected'));
