# Trip Heaven AI Travel Assistant

## Architecture

The feature is additive to the existing React/Vite frontend, NestJS backend, PostgreSQL database, and Sequelize models:

`ChatWidget -> Nest chat API -> KnowledgeService retrieval -> PostgreSQL/pgvector -> AI provider adapter`

Tour, destination, and published blog data is read from the existing Sequelize models. Descriptive text, itineraries, and article content are embedded into `knowledge_chunks`; current tour prices are hydrated from the relational tables before a response is generated. No user profile, booking contact, or other personal data is synchronized into the knowledge base.

`AiProvider` is an adapter token. The current adapter calls the Google Gemini API using a key from Google AI Studio. Chat generation uses Gemini Interactions streaming; embeddings use `gemini-embedding-001` with separate `RETRIEVAL_DOCUMENT` and `RETRIEVAL_QUERY` task types. A different provider can be registered without changing chat or retrieval services.

## Database setup

1. Confirm the PostgreSQL server permits the `vector` extension.
2. Run `sql/001-ai-rag.sql` against the Trip Heaven database. The script creates the extension and additive RAG/chat tables; it does not modify existing tourism data.
3. The SQL file is the explicit schema setup for the vector column and chat tables; Sequelize models map the chat tables to the existing application code.

The `knowledge_chunks.embedding` column uses pgvector. The index uses cosine distance and HNSW. pgvector supports vector similarity operations and HNSW indexes; the extension must be installed on the actual PostgreSQL server before running the script: https://github.com/pgvector/pgvector.

## Environment

`AppModule` loads `src/.env` relative to the backend working directory. Add `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_EMBEDDING_MODEL=gemini-embedding-001`, and `GEMINI_EMBEDDING_DIMENSIONS=1536` to that file. Create the key in Google AI Studio and keep it backend-only; do not use a Vite variable or commit it. Choose a chat model available to the AI Studio project. The 1536-dimensional embedding setting stays below pgvector HNSW's vector dimension limit. If the embedding model or dimensions change, run Knowledge Base sync again so vectors are regenerated consistently.

## Run and synchronize

From `src/backend`:

```sh
npm run dev
```

Sign in with an Admin token and call `POST http://localhost:3000/knowledge/sync` to create/update embeddings. Sync is idempotent: unchanged source content and embedding-model configuration are skipped, and removed/inactive sources are deleted from the index. Knowledge routes require both JWT authentication and the Admin role.

## API

The app currently has no global `/api` prefix, so use these routes as written:

- `POST /chat/conversations` — create an authenticated or guest conversation. Guest creation returns a bearer-like `guest_token`; keep it in session storage and send it as `x-chat-guest-token` on later requests, including requests to create another conversation in the same browser session.
- `GET /chat/conversations` — list the signed-in user's conversations and any guest conversations owned by the supplied guest token.
- `GET /chat/conversations/:id` — load the conversation and messages.
- `POST /chat/conversations/:id/messages` — send `{ "message": "..." }`, receives Server-Sent Events (`delta`, `sources`, `complete`, `chat_error`).
- `DELETE /chat/conversations/:id` — delete only an owned conversation.
- `POST /knowledge/sync`, `GET /knowledge`, `GET /knowledge/:id`, `DELETE /knowledge/:id` — Admin-only Knowledge Base management.

## RAG behavior and limits

- Sync includes active tours, their destinations, tour type, duration, itinerary and price options; all destinations; and published blog posts with categories and tags.
- Every chunk has document type/source/title metadata. Source hashes prevent duplicate embedding work.
- Vector retrieval has a configurable similarity floor and is capped to a small context.
- Exact prices are loaded from the current database rows for retrieved tours. Current departure inventory is not modeled in the existing schema, so the assistant must not claim a date is available.
- Retrieved text is treated as untrusted data by the system prompt. Response cards are built from actual active Tour rows.
- Guest conversations use a random secret token stored as a SHA-256 hash in the database. Authenticated conversations are scoped to `user_id`.
- Chat message requests are limited in-memory to 10 per user/IP per minute. For multiple backend instances, move this counter to a shared store such as Redis.

## Verification checklist

1. Run backend and frontend builds.
2. Run the SQL extension script, then call the Admin sync endpoint.
3. Ask about a tour and destination that exist, and compare the answer/card against the database.
4. Ask for unavailable dates, absent prices, or unrelated information; the assistant should say the data is unavailable rather than inventing facts.
5. Verify a guest token and a second user's JWT cannot read/delete someone else's conversation.
6. Disable or remove an indexed tour/blog and sync again; it should disappear from retrieval.
7. Temporarily unset the provider key and confirm the backend remains bootable while chat/sync returns a controlled configuration error.
