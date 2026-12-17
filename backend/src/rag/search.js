import { getPool } from '../db/pool.js';
import { embeddingsAvailable, embedTexts, toPgVector } from './embeddings.js';
import { RAG_CONFIG } from './config.js';

const STOPWORDS = new Set('a an and are as at be by for from how in into is it of on or that the their this to was were what when where which with'.split(' '));

export function buildKeywordTsQuery(input) {
  const terms = String(input || '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
  const useful = [...new Set(terms.filter((term) => term.length > 1 && !STOPWORDS.has(term)))];
  return useful.map((term) => `${term}:*`).join(' | ') || '__no_search_terms__:*';
}

export function reciprocalRankFusion(vectorRows, keywordRows, limit = RAG_CONFIG.topK) {
  const merged = new Map();
  for (const [rows, weight] of [[vectorRows, 0.6], [keywordRows, 0.4]]) {
    rows.forEach((row, index) => {
      const existing = merged.get(row.id) || { ...row, score: 0 };
      existing.score += weight / (60 + index + 1);
      merged.set(row.id, existing);
    });
  }
  return [...merged.values()].sort((a, b) => b.score - a.score).slice(0, limit);
}

export async function searchSources({ userId, projectId, query, documentIds = [], year, limit = RAG_CONFIG.topK, retrievalMode = 'hybrid' }) {
  const pool = getPool();
  const filters = [projectId, userId];
  const clauses = ['c.project_id = $1', 'c.user_id = $2', 'd.id = c.document_id', "d.status = 'ready'"];
  if (documentIds.length) { filters.push(documentIds); clauses.push(`d.id = ANY($${filters.length}::uuid[])`); }
  if (year) { filters.push(year); clauses.push(`d.year = $${filters.length}`); }
  const where = clauses.join(' AND ');
  const keywordQuery = buildKeywordTsQuery(query);
  const keywordParams = [...filters, keywordQuery, limit];
  const keyword = retrievalMode === 'vector' ? { rows: [] } : await pool.query(
    `SELECT c.id, c.document_id, d.title, d.authors, d.year, c.page_start, c.page_end,
            left(c.text, 700) AS snippet, ts_rank(c.tsv, to_tsquery('simple', $${filters.length + 1})) AS raw_score
     FROM source_chunks c JOIN source_documents d ON d.id = c.document_id
     WHERE ${where} AND c.tsv @@ to_tsquery('simple', $${filters.length + 1})
     ORDER BY raw_score DESC LIMIT $${filters.length + 2}`,
    keywordParams
  );
  let vectorRows = [];
  if (retrievalMode !== 'keyword' && embeddingsAvailable()) {
    const vector = await embedTexts([query], { taskType: 'RETRIEVAL_QUERY' });
    if (vector?.[0]) {
      const vectorParams = [...filters, toPgVector(vector[0]), limit];
      const { rows } = await pool.query(
        `SELECT c.id, c.document_id, d.title, d.authors, d.year, c.page_start, c.page_end,
                left(c.text, 700) AS snippet, 1 - (c.embedding <=> $${filters.length + 1}::vector) AS raw_score
         FROM source_chunks c JOIN source_documents d ON d.id = c.document_id
         WHERE ${where} AND c.embedding IS NOT NULL
         ORDER BY c.embedding <=> $${filters.length + 1}::vector LIMIT $${filters.length + 2}`,
        vectorParams
      );
      vectorRows = rows;
    }
  }
  let keywordRows = keyword.rows;
  if (!keywordRows.length && retrievalMode !== 'vector') {
    const trigramParams = [...filters, query, limit];
    const fallback = await pool.query(
      `SELECT c.id, c.document_id, d.title, d.authors, d.year, c.page_start, c.page_end,
              left(c.text, 700) AS snippet, similarity(c.text, $${filters.length + 1}) AS raw_score
       FROM source_chunks c JOIN source_documents d ON d.id = c.document_id
       WHERE ${where} AND similarity(c.text, $${filters.length + 1}) >= 0.08
       ORDER BY raw_score DESC LIMIT $${filters.length + 2}`,
      trigramParams
    );
    keywordRows = fallback.rows;
  }
  const results = retrievalMode === 'vector' ? vectorRows.slice(0, limit) : retrievalMode === 'keyword' ? keywordRows.slice(0, limit) : reciprocalRankFusion(vectorRows, keywordRows, limit);
  return { results, mode: retrievalMode === 'vector' ? 'vector-only' : vectorRows.length ? 'hybrid' : 'keyword-only', found: results.length > 0 };
}

export async function readPassage({ userId, projectId, documentId, pageStart, pageEnd }) {
  const { rows } = await getPool().query(
    `SELECT c.id, c.document_id, d.title, d.authors, d.year, c.page_start, c.page_end, c.text
     FROM source_chunks c JOIN source_documents d ON d.id = c.document_id
     WHERE c.user_id = $1 AND c.project_id = $2 AND c.document_id = $3
       AND c.page_start <= $5 AND c.page_end >= $4 ORDER BY c.chunk_index`,
    [userId, projectId, documentId, pageStart, pageEnd]
  );
  return rows;
}

export function assembleContext(results, maxCharacters = 16000) {
  let used = 0;
  const passages = [];
  for (const [index, result] of results.entries()) {
    const citation = `[${index + 1}] ${result.title}, p. ${result.page_start}${result.page_end !== result.page_start ? `-${result.page_end}` : ''}`;
    const block = `PASSAGE ${index + 1}\nCITATION HANDLE: ${citation}\n<source_data>\n${result.snippet}\n</source_data>`;
    if (used + block.length > maxCharacters) break;
    passages.push(block);
    used += block.length;
  }
  return passages.join('\n\n');
}
