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

const createTaskSchema = z.object({
  title: z.string().min(1).max(300),
  detail: z.string().max(2000).optional(),
  chapterId: z.string().uuid().optional(),
  dueDate: z.string().optional()
});

router.get('/', async (req, res) => {
  const { rows } = await getPool().query('SELECT * FROM tasks WHERE project_id = $1 ORDER BY status, due_date NULLS LAST, created_at', [req.project.id]);
  res.json({ tasks: rows });
});

router.post('/', validateBody(createTaskSchema), async (req, res) => {
  const { title, detail, chapterId, dueDate } = req.body;
  const { rows } = await getPool().query(
    `INSERT INTO tasks (project_id, chapter_id, title, detail, source, due_date) VALUES ($1, $2, $3, $4, 'user', $5) RETURNING *`,
    [req.project.id, chapterId || null, title, detail || null, dueDate || null]
  );
  res.status(201).json({ task: rows[0] });
});

router.post('/:taskId/toggle', async (req, res) => {
  const { rows } = await getPool().query('SELECT status FROM tasks WHERE id = $1 AND project_id = $2', [req.params.taskId, req.project.id]);

  if (!rows[0]) {
    return res.status(404).json({ message: 'Task not found.' });
  }

  const nextStatus = rows[0].status === 'done' ? 'open' : 'done';
  const { rows: updated } = await getPool().query(
    'UPDATE tasks SET status = $1, completed_at = CASE WHEN $1 = \'done\' THEN now() ELSE NULL END WHERE id = $2 RETURNING *',
    [nextStatus, req.params.taskId]
  );

  res.json({ task: updated[0] });
});

router.delete('/:taskId', async (req, res) => {
  await getPool().query('DELETE FROM tasks WHERE id = $1 AND project_id = $2', [req.params.taskId, req.project.id]);
  res.json({ ok: true });
});

export default router;
