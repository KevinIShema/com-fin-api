-- Tracks cumulative payment progress per obligation, so a verified loan
-- repayment (an arbitrary member-submitted amount, not necessarily matching
-- one installment exactly) can be applied against the schedule and show
-- partial progress instead of only ever being all-or-nothing paid.
ALTER TABLE "member_obligation" ADD COLUMN "paid_amount" BIGINT NOT NULL DEFAULT 0;
