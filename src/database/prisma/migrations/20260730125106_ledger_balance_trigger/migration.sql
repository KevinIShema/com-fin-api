-- Second line of defense for the ledger's zero-sum invariant (first line is
-- LedgerService.postTransaction()'s in-app validation). Enforced at the DB level
-- so no code path — including a future bug, a manual psql session, or a bypass
-- role — can ever persist an unbalanced transaction.

CREATE OR REPLACE FUNCTION check_transaction_balance() RETURNS TRIGGER AS $$
DECLARE
  debit_total BIGINT;
  credit_total BIGINT;
  target_transaction_id UUID;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_transaction_id := OLD.transaction_id;
  ELSE
    target_transaction_id := NEW.transaction_id;
  END IF;

  SELECT
    COALESCE(SUM(amount) FILTER (WHERE direction = 'debit'), 0),
    COALESCE(SUM(amount) FILTER (WHERE direction = 'credit'), 0)
  INTO debit_total, credit_total
  FROM "ledger_entry"
  WHERE transaction_id = target_transaction_id;

  IF debit_total <> credit_total THEN
    RAISE EXCEPTION 'Unbalanced transaction %: debits=% credits=%', target_transaction_id, debit_total, credit_total
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NULL;
END;
$$ LANGUAGE plpgsql;

-- MUST be a DEFERRABLE INITIALLY DEFERRED constraint trigger, not a plain
-- AFTER INSERT FOR EACH ROW trigger. A balanced transaction's legs are inserted as
-- multiple separate statements within the same DB transaction (LedgerRepository's
-- nested create). A non-deferred row trigger would fire after the FIRST leg lands,
-- while the set is still (correctly, transiently) unbalanced — breaking the very
-- first multi-leg transaction ever posted. Deferring to commit means it only
-- evaluates once every leg for that transaction_id is in.
CREATE CONSTRAINT TRIGGER "ledger_entry_balance_trigger"
  AFTER INSERT OR UPDATE OR DELETE ON "ledger_entry"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW
  EXECUTE FUNCTION check_transaction_balance();
