-- Extend the existing PayOS transaction table; do not create a parallel Payment table.
ALTER TABLE payos_payment_transactions
  ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'VND',
  ADD COLUMN IF NOT EXISTS refunded_amount NUMERIC(15, 0) NOT NULL DEFAULT 0 CHECK (refunded_amount >= 0),
  ADD COLUMN IF NOT EXISTS description VARCHAR(255),
  ADD COLUMN IF NOT EXISTS qr_code TEXT,
  ADD COLUMN IF NOT EXISTS failure_reason VARCHAR(255),
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS cancelled_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS expired_at TIMESTAMPTZ;

ALTER TABLE payos_payment_transactions
  DROP CONSTRAINT IF EXISTS payos_payment_transactions_status_check;
ALTER TABLE payos_payment_transactions
  ADD CONSTRAINT payos_payment_transactions_status_check
  CHECK (status IN ('initiated', 'pending', 'succeeded', 'failed', 'cancelled', 'expired', 'review_required', 'refunded', 'partially_refunded'));

CREATE INDEX IF NOT EXISTS payos_payment_status_created_idx
  ON payos_payment_transactions (status, created_at DESC);
CREATE INDEX IF NOT EXISTS payos_payment_transaction_reference_idx
  ON payos_payment_transactions (transaction_reference)
  WHERE transaction_reference IS NOT NULL;

DROP INDEX IF EXISTS payos_payment_one_active_per_booking_idx;
CREATE UNIQUE INDEX payos_payment_one_active_per_booking_idx
  ON payos_payment_transactions (booking_id)
  WHERE status IN ('initiated', 'pending', 'review_required');

CREATE TABLE IF NOT EXISTS payos_payment_events (
  event_id BIGSERIAL PRIMARY KEY,
  payment_id INTEGER REFERENCES payos_payment_transactions(payment_id) ON DELETE SET NULL,
  event_key VARCHAR(100) NOT NULL UNIQUE,
  event_type VARCHAR(30) NOT NULL,
  outcome VARCHAR(30) NOT NULL,
  order_code BIGINT,
  transaction_reference VARCHAR(100),
  note TEXT,
  safe_data JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS payos_payment_events_payment_created_idx
  ON payos_payment_events (payment_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payos_payment_events_order_code_idx
  ON payos_payment_events (order_code, created_at DESC);
