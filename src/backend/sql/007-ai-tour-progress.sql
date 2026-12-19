-- Run after 006. Existing jobs and tours remain readable.
ALTER TABLE ai_tour_jobs
  ADD COLUMN IF NOT EXISTS progress JSONB NOT NULL DEFAULT '{"reports":{}}'::jsonb;
