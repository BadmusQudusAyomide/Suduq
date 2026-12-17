import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { loadOwnedProject } from '../middleware/loadProject.js';
import { validateBody } from '../middleware/validate.js';

const router = Router({ mergeParams: true });

router.use(requireDatabase);
router.use(requireAuth);
router.use(loadOwnedProject);

async function loadOwnedChapter(req, res, next) {
  const { rows } = await getPool().query(
    'SELECT * FROM chapters WHERE id = $1 AND project_id = $2',
    [req.params.chapterId, req.project.id]
  );

  if (!rows[0]) {
    return res.status(404).json({ message: 'Chapter not found.' });
  }

  req.chapter = rows[0];
  return next();
}

const createChapterSchema = z.object({
  title: z.string().min(1).max(300),
  guidance: z.string().max(2000).optional(),
  wordGoal: z.number().int().positive().max(50000).optional(),
  position: z.number().int().min(0).optional()
});

const updateChapterSchema = z.object({
  title: z.string().min(1).max(300).optional(),
  guidance: z.string().max(2000).optional(),
  status: z.enum(['not_started', 'drafting', 'needs_work', 'done']).optional(),
  wordGoal: z.number().int().positive().max(50000).optional()
});

const saveContentSchema = z.object({
  contentJson: z.unknown().optional(),
  contentText: z.string().max(200000)
});

const reorderSchema = z.object({
  order: z.array(z.string().uuid()).min(1)
});

router.get('/', async (req, res) => {
  const { rows } = await getPool().query(
    'SELECT * FROM chapters WHERE project_id = $1 ORDER BY position',
    [req.project.id]
  );
  res.json({ chapters: rows });
});

router.post('/', validateBody(createChapterSchema), async (req, res) => {
  const { title, guidance, wordGoal, position } = req.body;
  const pool = getPool();

  let nextPosition = position;

  if (nextPosition === undefined) {
    const { rows } = await pool.query('SELECT COALESCE(MAX(position), -1) + 1 AS next FROM chapters WHERE project_id = $1', [req.project.id]);
    nextPosition = rows[0].next;
  }

  const { rows } = await pool.query(
    `INSERT INTO chapters (project_id, position, title, guidance, word_goal) VALUES ($1, $2, $3, $4, $5) RETURNING *`,
    [req.project.id, nextPosition, title, guidance || null, wordGoal || null]
  );

  res.status(201).json({ chapter: rows[0] });
});

router.patch('/reorder', validateBody(reorderSchema), async (req, res) => {
  const { order } = req.body;
  const pool = getPool();

  for (let i = 0; i < order.length; i += 1) {
    await pool.query('UPDATE chapters SET position = $1 WHERE id = $2 AND project_id = $3', [i, order[i], req.project.id]);
  }

  res.json({ ok: true });
});

router.get('/:chapterId', loadOwnedChapter, async (req, res) => {
  res.json({ chapter: req.chapter });
});

router.patch('/:chapterId', loadOwnedChapter, validateBody(updateChapterSchema), async (req, res) => {
  const fields = req.body;
  const columns = { title: 'title', guidance: 'guidance', status: 'status', wordGoal: 'word_goal' };
  const sets = [];
  const values = [];

  for (const [key, column] of Object.entries(columns)) {
    if (fields[key] !== undefined) {
      values.push(fields[key]);
      sets.push(`${column} = $${values.length}`);
    }
  }

  if (!sets.length) {
    return res.json({ chapter: req.chapter });
  }

  values.push(req.chapter.id);
  const { rows } = await getPool().query(
    `UPDATE chapters SET ${sets.join(', ')}, updated_at = now() WHERE id = $${values.length} RETURNING *`,
    values
  );

  res.json({ chapter: rows[0] });
});

/** Autosave endpoint — called debounced from the editor. */
router.put('/:chapterId/content', loadOwnedChapter, validateBody(saveContentSchema), async (req, res) => {
  const { contentJson, contentText } = req.body;

  const { rows } = await getPool().query(
    `UPDATE chapters SET content_json = $1, content_text = $2, updated_at = now() WHERE id = $3 RETURNING id, updated_at`,
    [contentJson ? JSON.stringify(contentJson) : null, contentText, req.chapter.id]
  );

  res.json({ ok: true, updatedAt: rows[0].updated_at });
});

router.delete('/:chapterId', loadOwnedChapter, async (req, res) => {
  await getPool().query('DELETE FROM chapters WHERE id = $1', [req.chapter.id]);
  res.json({ ok: true });
});

// --- Suggestions (pending edits the agent proposed; the user reviews them here) ---

router.get('/:chapterId/suggestions', loadOwnedChapter, async (req, res) => {
  const { rows } = await getPool().query(
    `SELECT * FROM suggestions WHERE chapter_id = $1 AND status = 'pending' ORDER BY created_at`,
    [req.chapter.id]
  );
  res.json({ suggestions: rows });
});

router.post('/:chapterId/suggestions/:suggestionId/accept', loadOwnedChapter, async (req, res) => {
  const { rows } = await getPool().query(
    `UPDATE suggestions SET status = 'accepted', resolved_at = now() WHERE id = $1 AND chapter_id = $2 RETURNING *`,
    [req.params.suggestionId, req.chapter.id]
  );

  if (!rows[0]) {
    return res.status(404).json({ message: 'Suggestion not found.' });
  }

  res.json({ suggestion: rows[0] });
});

router.post('/:chapterId/suggestions/:suggestionId/reject', loadOwnedChapter, async (req, res) => {
  const { rows } = await getPool().query(
    `UPDATE suggestions SET status = 'rejected', resolved_at = now() WHERE id = $1 AND chapter_id = $2 RETURNING *`,
    [req.params.suggestionId, req.chapter.id]
  );

  if (!rows[0]) {
    return res.status(404).json({ message: 'Suggestion not found.' });
  }

  res.json({ suggestion: rows[0] });
});

// --- Comments (agent/supervisor/user anchored comments) ---

router.get('/:chapterId/comments', loadOwnedChapter, async (req, res) => {
  const { rows } = await getPool().query('SELECT * FROM comments WHERE chapter_id = $1 ORDER BY created_at', [req.chapter.id]);
  res.json({ comments: rows });
});

router.post('/:chapterId/comments/:commentId/resolve', loadOwnedChapter, async (req, res) => {
  const { rows } = await getPool().query(
    'UPDATE comments SET resolved = true WHERE id = $1 AND chapter_id = $2 RETURNING *',
    [req.params.commentId, req.chapter.id]
  );

  if (!rows[0]) {
    return res.status(404).json({ message: 'Comment not found.' });
  }

  res.json({ comment: rows[0] });
});

export default router;
