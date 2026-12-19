-- Run once after the existing bookings table has been created.
-- MoMo's notification (IPN) is the source of truth for payment completion.
CREATE TABLE IF NOT EXISTS momo_payment_transactions (
  payment_id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(booking_id) ON DELETE CASCADE,
  order_id VARCHAR(200) NOT NULL UNIQUE,
  request_id VARCHAR(50) NOT NULL UNIQUE,
  amount NUMERIC(15, 0) NOT NULL CHECK (amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'initiated'
    CHECK (status IN ('initiated', 'pending', 'succeeded', 'failed')),
  pay_url TEXT,
  momo_trans_id VARCHAR(64),
  result_code INTEGER,
  result_message VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS momo_payment_booking_created_idx
  ON momo_payment_transactions (booking_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS momo_payment_one_active_per_booking_idx
  ON momo_payment_transactions (booking_id)
  WHERE status IN ('initiated', 'pending');
