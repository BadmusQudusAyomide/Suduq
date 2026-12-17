-- Source documents and page-aware chunks for project-scoped RAG.
-- The default dimension matches EMBEDDINGS_DIM in .env.example. A dimension
-- change requires a new migration and re-embedding existing documents.
CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS source_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  authors JSONB NOT NULL DEFAULT '[]'::jsonb,
  year INTEGER,
  doi TEXT,
  type TEXT NOT NULL CHECK (type IN ('pdf', 'docx', 'txt', 'md', 'url_note')),
  file_name TEXT,
  file_size INTEGER,
  file_data BYTEA,
  page_count INTEGER,
  status TEXT NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'processing', 'ready', 'failed')),
  error_message TEXT,
  reference_id UUID REFERENCES "references"(id) ON DELETE SET NULL,
  embedding_model TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_source_documents_project ON source_documents(project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_source_documents_user_project ON source_documents(user_id, project_id);

CREATE TABLE IF NOT EXISTS source_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES source_documents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  project_id UUID NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  chunk_index INTEGER NOT NULL,
  page_start INTEGER NOT NULL,
  page_end INTEGER NOT NULL,
  text TEXT NOT NULL,
  token_estimate INTEGER NOT NULL,
  embedding vector(1536),
  tsv TSVECTOR GENERATED ALWAYS AS (to_tsvector('simple', coalesce(text, ''))) STORED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(document_id, chunk_index)
);

CREATE INDEX IF NOT EXISTS idx_source_chunks_project_document ON source_chunks(project_id, document_id);
CREATE INDEX IF NOT EXISTS idx_source_chunks_tsv ON source_chunks USING GIN(tsv);

DO $$
BEGIN
  BEGIN
    EXECUTE 'CREATE INDEX idx_source_chunks_embedding_hnsw ON source_chunks USING hnsw (embedding vector_cosine_ops)';
  EXCEPTION WHEN OTHERS THEN
    BEGIN
      EXECUTE 'CREATE INDEX idx_source_chunks_embedding_ivfflat ON source_chunks USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100)';
    EXCEPTION WHEN OTHERS THEN
      RAISE NOTICE 'Could not create vector index; keyword-only mode remains available: %', SQLERRM;
    END;
  END;
END $$;
