import { Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import { getPool } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { loadOwnedProject } from '../middleware/loadProject.js';
import { ALLOWED_SOURCE_TYPES, RAG_CONFIG, sourceLimitForPlan } from '../rag/config.js';
import { enqueueSource } from '../rag/queue.js';
import { searchSources, readPassage } from '../rag/search.js';
import { checkChapterClaims, extractSourceFacts, summarizeSource } from '../rag/insights.js';

const router = Router({ mergeParams: true });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: RAG_CONFIG.maxUploadBytes, files: 20 } });
router.use(requireDatabase, requireAuth, loadOwnedProject);

async function currentPlan(userId) {
  const { rows } = await getPool().query("SELECT plan_key FROM subscriptions WHERE user_id = $1 AND status = 'active' AND (current_period_end IS NULL OR current_period_end > now()) ORDER BY created_at DESC LIMIT 1", [userId]);
  return rows[0]?.plan_key || 'free';
}

router.get('/', async (req, res) => {
  const { rows } = await getPool().query('SELECT id,title,authors,year,doi,type,file_name,file_size,page_count,status,error_message,reference_id,embedding_model,created_at FROM source_documents WHERE user_id = $1 AND project_id = $2 ORDER BY created_at DESC', [req.user.id, req.project.id]);
  res.json({ sources: rows, embeddingsAvailable: Boolean(RAG_CONFIG.embeddingKey), limit: sourceLimitForPlan(await currentPlan(req.user.id)) });
});

router.post('/upload', upload.array('files', 20), async (req, res) => {
  const files = req.files || [];
  if (!files.length) return res.status(400).json({ message: 'Choose at least one PDF, DOCX, TXT, or Markdown file.' });
  const pool = getPool();
  const { rows: countRows } = await pool.query('SELECT count(*)::int AS count FROM source_documents WHERE user_id = $1 AND project_id = $2 AND status != \'failed\'', [req.user.id, req.project.id]);
  const limit = sourceLimitForPlan(await currentPlan(req.user.id));
  if (countRows[0].count + files.length > limit) return res.status(403).json({ message: `Your plan allows ${limit} sources per project.` });
  const created = [];
  for (const file of files) {
    const type = ALLOWED_SOURCE_TYPES.get(file.mimetype) || (file.originalname.toLowerCase().endsWith('.md') ? 'md' : file.originalname.toLowerCase().endsWith('.txt') ? 'txt' : null);
    if (!type) return res.status(415).json({ message: `${file.originalname} is not a supported source type.` });
    const { rows } = await pool.query(`INSERT INTO source_documents (user_id,project_id,title,type,file_name,file_size,file_data,original_file_data,file_mime_type,status,embedding_model) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'queued',$10) RETURNING id,title,status`, [req.user.id, req.project.id, file.originalname.replace(/\.[^.]+$/, ''), type, file.originalname, file.size, file.buffer, file.buffer, file.mimetype, RAG_CONFIG.embeddingModel]);
    created.push(rows[0]);
    enqueueSource(rows[0].id);
  }
  res.status(202).json({ sources: created, embeddingsAvailable: Boolean(RAG_CONFIG.embeddingKey) });
});

router.post('/search', async (req, res) => {
  const schema = z.object({ query: z.string().min(1).max(1000), documentIds: z.array(z.string().uuid()).optional(), year: z.number().int().optional(), limit: z.number().int().min(1).max(20).optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid source search.' });
  res.json(await searchSources({ userId: req.user.id, projectId: req.project.id, ...parsed.data }));
});

router.post('/claim-check', async (req, res) => {
  const parsed = z.object({ chapterId: z.string().uuid() }).safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'A chapter is required.' });
  res.json(await checkChapterClaims({ userId: req.user.id, projectId: req.project.id, chapterId: parsed.data.chapterId }));
});

router.get('/:sourceId', async (req, res) => {
  const { rows } = await getPool().query('SELECT id,title,authors,year,doi,type,file_name,file_size,page_count,status,error_message,reference_id,embedding_model,created_at FROM source_documents WHERE id = $1 AND user_id = $2 AND project_id = $3', [req.params.sourceId, req.user.id, req.project.id]);
  if (!rows[0]) return res.status(404).json({ message: 'Source not found.' });
  res.json({ source: rows[0] });
});

router.get('/:sourceId/passages', async (req, res) => {
  const pageStart = Number(req.query.pageStart) || 1;
  const pageEnd = Number(req.query.pageEnd) || pageStart;
  res.json({ passages: await readPassage({ userId: req.user.id, projectId: req.project.id, documentId: req.params.sourceId, pageStart, pageEnd }) });
});

router.get('/:sourceId/file', async (req, res) => {
  const { rows } = await getPool().query('SELECT file_name, file_mime_type, original_file_data FROM source_documents WHERE id = $1 AND user_id = $2 AND project_id = $3', [req.params.sourceId, req.user.id, req.project.id]);
  if (!rows[0]?.original_file_data) return res.status(404).json({ message: 'Original document is not available.' });
  res.type(rows[0].file_mime_type || 'application/octet-stream');
  res.setHeader('Content-Disposition', `inline; filename="${String(rows[0].file_name || 'source').replace(/[^\w. -]/g, '_')}"`);
  res.send(rows[0].original_file_data);
});

router.get('/:sourceId/summary', async (req, res) => {
  res.json(await summarizeSource({ userId: req.user.id, projectId: req.project.id, documentId: req.params.sourceId }));
});

router.get('/:sourceId/facts', async (req, res) => {
  res.json(await extractSourceFacts({ userId: req.user.id, projectId: req.project.id, documentId: req.params.sourceId }));
});

router.patch('/:sourceId', async (req, res) => {
  const schema = z.object({ title: z.string().min(1).max(500).optional(), authors: z.array(z.string()).optional(), year: z.number().int().nullable().optional(), doi: z.string().max(200).nullable().optional(), referenceId: z.string().uuid().nullable().optional() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ message: 'Invalid source metadata.' });
  const fields = []; const values = [req.params.sourceId, req.user.id, req.project.id];
  for (const [key, value] of Object.entries(parsed.data)) { const column = key === 'referenceId' ? 'reference_id' : key; fields.push(`${column} = $${values.length + 1}`); values.push(key === 'authors' ? JSON.stringify(value) : value); }
  if (!fields.length) return res.status(400).json({ message: 'No metadata changes provided.' });
  const { rows } = await getPool().query(`UPDATE source_documents SET ${fields.join(', ')} WHERE id = $1 AND user_id = $2 AND project_id = $3 RETURNING id,title,authors,year,doi,reference_id,status`, values);
  if (!rows[0]) return res.status(404).json({ message: 'Source not found.' });
  res.json({ source: rows[0] });
});

router.delete('/:sourceId', async (req, res) => {
  const result = await getPool().query('DELETE FROM source_documents WHERE id = $1 AND user_id = $2 AND project_id = $3', [req.params.sourceId, req.user.id, req.project.id]);
  if (!result.rowCount) return res.status(404).json({ message: 'Source not found.' });
  res.status(204).end();
});

export default router;
