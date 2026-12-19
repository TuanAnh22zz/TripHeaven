-- PayOS payment links and webhook-confirmed booking payments.
UPDATE bookings SET payment_method = 'payos'
WHERE payment_method IN ('momo', 'vnpay') AND status = 'pending';

CREATE TABLE IF NOT EXISTS payos_payment_transactions (
  payment_id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(booking_id) ON DELETE CASCADE,
  order_code BIGINT NOT NULL UNIQUE,
  payment_link_id VARCHAR(100) UNIQUE,
  amount NUMERIC(15, 0) NOT NULL CHECK (amount > 0),
  status VARCHAR(20) NOT NULL DEFAULT 'initiated'
    CHECK (status IN ('initiated', 'pending', 'succeeded', 'failed')),
  checkout_url TEXT,
  transaction_reference VARCHAR(100),
  result_message VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS payos_payment_booking_created_idx
  ON payos_payment_transactions (booking_id, created_at DESC);

CREATE UNIQUE INDEX IF NOT EXISTS payos_payment_one_active_per_booking_idx
  ON payos_payment_transactions (booking_id)
  WHERE status IN ('initiated', 'pending');
