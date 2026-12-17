import { getPool } from '../db/pool.js';
import { RAG_CONFIG } from './config.js';
import { extractPages } from './extract.js';
import { chunkPages, extractMetadata } from './text.js';
import { embedTexts, toPgVector } from './embeddings.js';

let running = false;
const queue = [];

export function enqueueSource(documentId) {
  if (!queue.includes(documentId)) queue.push(documentId);
  void drain();
}

async function processSource(documentId) {
  const pool = getPool();
  const { rows } = await pool.query('SELECT * FROM source_documents WHERE id = $1', [documentId]);
  const document = rows[0];
  if (!document) return;
  try {
    await pool.query("UPDATE source_documents SET status = 'processing', error_message = NULL WHERE id = $1", [documentId]);
    const pages = await extractPages(document.file_data, document.type);
    if (pages.length > RAG_CONFIG.maxPages) throw new Error(`This source has ${pages.length} pages; the limit is ${RAG_CONFIG.maxPages}.`);
    const chunks = chunkPages(pages, RAG_CONFIG);
    if (!chunks.length) throw new Error('No readable text was found in this source.');
    const vectors = await embedTexts(chunks.map((chunk) => chunk.text));
    await pool.query('DELETE FROM source_chunks WHERE document_id = $1', [documentId]);
    for (let i = 0; i < chunks.length; i += 1) {
      const chunk = chunks[i];
      await pool.query(
        `INSERT INTO source_chunks (document_id, user_id, project_id, chunk_index, page_start, page_end, text, token_estimate, embedding)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [documentId, document.user_id, document.project_id, chunk.chunkIndex, chunk.pageStart, chunk.pageEnd, chunk.text, chunk.tokenEstimate, toPgVector(vectors?.[i])]
      );
    }
    const metadata = extractMetadata(pages);
    await pool.query(
      `UPDATE source_documents SET status = 'ready', page_count = $2, title = CASE WHEN title = 'Untitled source' THEN $3 ELSE title END,
       authors = CASE WHEN authors = '[]'::jsonb THEN $4::jsonb ELSE authors END, year = COALESCE(year, $5), doi = COALESCE(doi, $6), embedding_model = $7, file_data = NULL WHERE id = $1`,
      [documentId, pages.length, metadata.title, JSON.stringify(metadata.authors), metadata.year, metadata.doi, RAG_CONFIG.embeddingModel]
    );
  } catch (error) {
    await pool.query('UPDATE source_documents SET status = \'failed\', error_message = $2, file_data = NULL WHERE id = $1', [documentId, error.message?.slice(0, 500) || 'Processing failed.']);
  }
}

async function drain() {
  if (running) return;
  running = true;
  try { while (queue.length) await processSource(queue.shift()); } finally { running = false; }
}

export async function resumeSourceQueue() {
  const { rows } = await getPool().query("SELECT id FROM source_documents WHERE status IN ('queued', 'processing') ORDER BY created_at");
  rows.forEach((row) => enqueueSource(row.id));
}
