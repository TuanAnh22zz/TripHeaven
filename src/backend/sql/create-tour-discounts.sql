CREATE TABLE IF NOT EXISTS public.tour_discounts (
  discount_id SERIAL PRIMARY KEY,
  tour_id INTEGER NOT NULL UNIQUE
    REFERENCES public.tours (tour_id) ON DELETE CASCADE,
  discount_percent NUMERIC(5, 2) NOT NULL DEFAULT 0
    CHECK (discount_percent >= 0 AND discount_percent <= 100),
  is_active BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Nếu trước đó đã thêm discount_percent vào tours, chuyển các mức đã lưu sang bảng mới.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'tours'
      AND column_name = 'discount_percent'
  ) THEN
    EXECUTE $migration$
      INSERT INTO public.tour_discounts (
        tour_id,
        discount_percent,
        is_active,
        created_at,
        updated_at
      )
      SELECT
        tour_id,
        COALESCE(discount_percent, 0),
        COALESCE(discount_percent, 0) > 0,
        NOW(),
        NOW()
      FROM public.tours
      ON CONFLICT (tour_id) DO UPDATE SET
        discount_percent = EXCLUDED.discount_percent,
        is_active = EXCLUDED.is_active,
        updated_at = NOW()
    $migration$;
  END IF;
END $$;
