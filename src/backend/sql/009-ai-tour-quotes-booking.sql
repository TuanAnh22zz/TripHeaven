BEGIN;
CREATE TABLE IF NOT EXISTS ai_tour_quotes (
  id UUID PRIMARY KEY,
  tour_id UUID NOT NULL REFERENCES custom_tours(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  tour_version INTEGER NOT NULL CHECK (tour_version > 0),
  version INTEGER NOT NULL CHECK (version > 0),
  tour_title VARCHAR(120) NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('PENDING_REVIEW','CONFIRMED','REJECTED','SUPERSEDED')),
  snapshots JSONB NOT NULL DEFAULT '[]',
  lines JSONB NOT NULL DEFAULT '[]',
  total NUMERIC(15,0),
  currency VARCHAR(3) NOT NULL DEFAULT 'VND' CHECK (currency = 'VND'),
  expires_at TIMESTAMPTZ,
  reviewer_id INTEGER,
  review_note VARCHAR(500),
  audit JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (status <> 'CONFIRMED' OR (total IS NOT NULL AND total > 0 AND expires_at IS NOT NULL AND reviewer_id IS NOT NULL))
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_tour_quote_revision_unique ON ai_tour_quotes (tour_id, version);
ALTER TABLE bookings ALTER COLUMN tour_id DROP NOT NULL;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS booking_type VARCHAR(15) NOT NULL DEFAULT 'SYSTEM_TOUR';
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS ai_tour_quote_id UUID REFERENCES ai_tour_quotes(id) ON DELETE RESTRICT;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'booking_tour_reference_exclusive' AND conrelid = 'bookings'::regclass) THEN
    ALTER TABLE bookings ADD CONSTRAINT booking_tour_reference_exclusive CHECK (
      (booking_type = 'SYSTEM_TOUR' AND tour_id IS NOT NULL AND ai_tour_quote_id IS NULL)
      OR (booking_type = 'AI_TOUR' AND tour_id IS NULL AND ai_tour_quote_id IS NOT NULL)
    );
  END IF;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS booking_ai_quote_unique ON bookings (ai_tour_quote_id);
COMMIT;
