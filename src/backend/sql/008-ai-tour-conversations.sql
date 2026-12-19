CREATE TABLE IF NOT EXISTS ai_tour_conversations (
  id UUID PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  draft JSONB NOT NULL DEFAULT '{}'::jsonb,
  version INTEGER NOT NULL DEFAULT 1 CHECK (version > 0),
  job_id UUID,
  pending_key UUID,
  pending_until TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS ai_tour_conversation_owner ON ai_tour_conversations (user_id, updated_at);
CREATE TABLE IF NOT EXISTS ai_tour_messages (
  id UUID PRIMARY KEY,
  conversation_id UUID NOT NULL REFERENCES ai_tour_conversations(id) ON DELETE CASCADE,
  position INTEGER NOT NULL,
  role VARCHAR(12) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS ai_tour_message_order ON ai_tour_messages (conversation_id, position);
