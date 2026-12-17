-- Improves keyword fallback for paraphrased/partial queries.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE INDEX IF NOT EXISTS idx_source_chunks_text_trgm ON source_chunks USING GIN (text gin_trgm_ops);
