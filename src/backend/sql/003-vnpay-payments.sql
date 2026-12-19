-- VNPay one-time payment records. Apply once after the bookings table exists.
-- Re-route previous pending MoMo selections to VNPay. No MoMo IPN was configured.
UPDATE bookings SET payment_method = 'vnpay'
WHERE payment_method = 'momo' AND status = 'pending';

CREATE TABLE IF NOT EXISTS vnpay_payment_transactions (
  payment_id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(booking_id) ON DELETE CASCADE,
  txn_ref VARCHAR(100) NOT NULL UNIQUE,
  amount NUMERIC(15, 0) NOT NULL CHECK (amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'initiated'
    CHECK (status IN ('initiated', 'pending', 'succeeded', 'failed')),
  pay_url TEXT,
  transaction_no VARCHAR(50),
  response_code VARCHAR(2),
  transaction_status VARCHAR(2),
  result_message VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS vnpay_payment_booking_created_idx
  ON vnpay_payment_transactions (booking_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS vnpay_payment_one_active_per_booking_idx
  ON vnpay_payment_transactions (booking_id)
  WHERE status IN ('initiated', 'pending');
