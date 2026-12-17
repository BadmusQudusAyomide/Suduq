import '../src/env.js';
import crypto from 'node:crypto';
import { getPool } from '../src/db/pool.js';
import { embeddingsAvailable, embedTexts, toPgVector } from '../src/rag/embeddings.js';
import { searchSources } from '../src/rag/search.js';

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is required for the real RAG evaluation.');
  process.exitCode = 1;
} else {
  const pool = getPool();
  const userId = crypto.randomUUID();
  const projectId = crypto.randomUUID();
  const docs = [
    ['Mobile Learning Study', ['The study examined mobile learning. Participants were 84 undergraduate students.', 'The survey used a five-point engagement scale.', 'The authors found that short mobile lessons improved weekly revision.']],
    ['Rural Clinic Access', ['The project measured access to primary care in three rural districts.', 'The sample included 126 households selected by cluster sampling.', 'Travel time and medicine stock-outs were the largest barriers.']],
    ['Solar Microgrid Trial', ['The field trial evaluated a solar microgrid in a coastal community.', 'Researchers monitored 38 homes for six months.', 'Evening electricity availability increased after installation.']],
    ['Teacher Feedback Review', ['The review studied written feedback in secondary schools.', 'It analysed 240 marked assignments from twelve teachers.', 'Specific comments were associated with stronger revision quality.']],
    ['Flood Risk Mapping', ['The mapping study assessed flood exposure in a rapidly growing city.', 'Satellite imagery from 2018 and 2023 was compared.', 'Low-lying informal settlements had the highest exposure.']],
    ['Nutrition Intervention', ['The intervention tested nutrition counselling for new mothers.', 'A controlled sample of 72 mothers was followed for twelve weeks.', 'Counselling improved dietary diversity but not household income.']]
  ];
  const questions = [
    ['How many learners took part?', 0, 1], ['What rating instrument did the researchers use?', 0, 2], ['What changed after the lessons?', 0, 3],
    ['How many homes or families were surveyed?', 1, 2], ['How were households chosen?', 1, 2], ['What made clinic access difficult?', 1, 3],
    ['How many residences were monitored?', 2, 2], ['What type of power project was tested?', 2, 1], ['What happened to evening power supply?', 2, 3],
    ['How many assignments were examined?', 3, 2], ['What kind of comments helped pupils revise?', 3, 3], ['Who provided the feedback?', 3, 1],
    ['Which places faced the greatest flood danger?', 4, 3], ['What imagery years were compared?', 4, 2], ['What hazard did the map measure?', 4, 1],
    ['How many mothers joined the programme?', 5, 2], ['How long were mothers followed?', 5, 2], ['What improved after counselling?', 5, 3]
  ];
  const hits = { 'keyword-only': { top3: 0, top8: 0 }, 'vector-only': { top3: 0, top8: 0 }, hybrid: { top3: 0, top8: 0 } };
  try {
    await pool.query('BEGIN');
    await pool.query(`INSERT INTO users (id,email,password_hash) VALUES ($1,$2,'evaluation')`, [userId, `rag-eval-${userId}@test.invalid`]);
    await pool.query(`INSERT INTO projects (id,owner_id,title) VALUES ($1,$2,'RAG evaluation')`, [projectId, userId]);
    for (const [title, pages] of docs) {
      const documentId = crypto.randomUUID();
      await pool.query(`INSERT INTO source_documents (id,user_id,project_id,title,type,status,year) VALUES ($1,$2,$3,$4,'txt','ready',2024)`, [documentId, userId, projectId, title]);
      for (let page = 0; page < pages.length; page += 1) {
        await pool.query(`INSERT INTO source_chunks (document_id,user_id,project_id,chunk_index,page_start,page_end,text,token_estimate) VALUES ($1,$2,$3,$4,$5,$5,$6,20)`, [documentId, userId, projectId, page, page + 1, pages[page]]);
      }
    }
    if (embeddingsAvailable()) {
      const rows = (await pool.query('SELECT id,text FROM source_chunks WHERE project_id = $1 ORDER BY created_at', [projectId])).rows;
      const vectors = await embedTexts(rows.map((row) => row.text));
      for (let i = 0; i < rows.length; i += 1) await pool.query('UPDATE source_chunks SET embedding = $2 WHERE id = $1', [rows[i].id, toPgVector(vectors[i])]);
    }
    await pool.query('COMMIT');
    for (const mode of Object.keys(hits)) {
      if (mode === 'vector-only' && !embeddingsAvailable()) continue;
      for (const [query, docIndex, page] of questions) {
        const result = await searchSources({ userId, projectId, query, retrievalMode: mode, limit: 8 });
        const ranks = result.results.map((item) => item.title === docs[docIndex][0] && item.page_start === page);
        if (ranks.slice(0, 3).some(Boolean)) hits[mode].top3 += 1;
        if (ranks.slice(0, 8).some(Boolean)) hits[mode].top8 += 1;
      }
    }
    const total = questions.length;
    console.table(Object.entries(hits).map(([mode, values]) => ({ mode, top3: mode === 'vector-only' && !embeddingsAvailable() ? 'unavailable (no embedding key)' : `${values.top3}/${total} (${(values.top3 / total * 100).toFixed(1)}%)`, top8: mode === 'vector-only' && !embeddingsAvailable() ? 'unavailable (no embedding key)' : `${values.top8}/${total} (${(values.top8 / total * 100).toFixed(1)}%)` })));
    if (!embeddingsAvailable()) console.log('Embeddings unavailable in backend/.env; vector-only and hybrid-with-vector are not real provider measurements.');
  } finally {
    await pool.query('DELETE FROM users WHERE id = $1', [userId]);
    await pool.end();
  }
}
