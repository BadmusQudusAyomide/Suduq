ALTER TABLE source_documents
  ADD COLUMN IF NOT EXISTS original_file_data BYTEA,
  ADD COLUMN IF NOT EXISTS file_mime_type TEXT;

CREATE INDEX IF NOT EXISTS idx_source_documents_original_file
  ON source_documents(id)
  WHERE original_file_data IS NOT NULL;
