-- Run after confirming the PostgreSQL server supports pgvector.
-- This script only creates the additive RAG tables and does not alter existing tour/user data.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS knowledge_documents (
  document_id BIGSERIAL PRIMARY KEY,
  document_type VARCHAR(32) NOT NULL,
  source_id INTEGER NOT NULL,
  title TEXT NOT NULL,
  source_hash CHAR(64) NOT NULL,
  source_updated_at TIMESTAMPTZ,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_type, source_id)
);

CREATE TABLE IF NOT EXISTS knowledge_chunks (
  chunk_id BIGSERIAL PRIMARY KEY,
  document_id BIGINT NOT NULL REFERENCES knowledge_documents(document_id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  embedding VECTOR(1536) NOT NULL,
  content_hash CHAR(64) NOT NULL,
  UNIQUE (document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS knowledge_chunks_metadata_gin_idx
  ON knowledge_chunks USING GIN (metadata);

CREATE INDEX IF NOT EXISTS knowledge_chunks_embedding_hnsw_idx
  ON knowledge_chunks USING hnsw (embedding vector_cosine_ops);

CREATE TABLE IF NOT EXISTS chat_conversations (
  conversation_id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(user_id) ON DELETE CASCADE,
  guest_token_hash CHAR(64),
  title VARCHAR(160) NOT NULL DEFAULT 'Cuộc trò chuyện mới',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chat_conversations_owner_check CHECK (user_id IS NOT NULL OR guest_token_hash IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS chat_conversations_user_updated_idx
  ON chat_conversations (user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS chat_conversations_guest_token_idx
  ON chat_conversations (guest_token_hash);

CREATE TABLE IF NOT EXISTS chat_messages (
  message_id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES chat_conversations(conversation_id) ON DELETE CASCADE,
  role VARCHAR(16) NOT NULL CHECK (role IN ('user', 'assistant')),
  content TEXT NOT NULL,
  sources JSONB NOT NULL DEFAULT '[]'::jsonb,
  tour_cards JSONB NOT NULL DEFAULT '[]'::jsonb,
  model VARCHAR(100),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS chat_messages_conversation_created_idx
  ON chat_messages (conversation_id, created_at);
