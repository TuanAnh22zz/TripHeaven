CREATE TABLE IF NOT EXISTS custom_tours (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  request JSONB NOT NULL,
  plan JSONB NOT NULL,
  version INTEGER NOT NULL DEFAULT 1,
  saved BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS custom_tours_owner_updated ON custom_tours (user_id, updated_at DESC);

CREATE TABLE IF NOT EXISTS ai_tour_jobs (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  request_key UUID NOT NULL,
  request JSONB NOT NULL,
  destinations JSONB NOT NULL,
  status VARCHAR(24) NOT NULL,
  tasks JSONB NOT NULL,
  stage VARCHAR(24),
  attempt INTEGER NOT NULL DEFAULT 1,
  deadline_at TIMESTAMPTZ NOT NULL,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  execution_id VARCHAR(64),
  candidates JSONB NOT NULL DEFAULT '[]'::jsonb,
  draft JSONB,
  revision JSONB,
  error VARCHAR(250),
  tour_id UUID,
  demo BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_tour_jobs_user_request_unique ON ai_tour_jobs (user_id, request_key);
CREATE INDEX IF NOT EXISTS ai_tour_jobs_status_deadline ON ai_tour_jobs (status, deadline_at);
