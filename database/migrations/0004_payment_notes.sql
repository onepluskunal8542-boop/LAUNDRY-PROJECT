-- LaundryDesk — 0004_payment_notes.sql
-- Optional free-text note on a payment (e.g. "paid by son", "advance returned").
-- Notes are informational only and never affect the balance calculation.

ALTER TABLE payments ADD COLUMN IF NOT EXISTS note TEXT
    CHECK (note IS NULL OR length(trim(note)) BETWEEN 1 AND 200);

COMMENT ON COLUMN payments.note IS 'Optional owner note; never used in balance maths.';
