import { Router } from 'express';
import { getPool } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { requireAuth, requireAdmin } from '../middleware/requireAuth.js';
import { grantCredits } from '../billing/ledger.js';

const router = Router();

router.use(requireDatabase);
router.use(requireAuth);
router.use(requireAdmin);

// Document contents are never queried here by design — only counts/metadata.
router.get('/overview', async (_req, res) => {
  const pool = getPool();

  const [users, signupsByDay, activeUsers, revenue, credits, failedPayments] = await Promise.all([
    pool.query('SELECT COUNT(*) AS total FROM users'),
    pool.query(`
      SELECT to_char(created_at, 'YYYY-MM-DD') AS day, COUNT(*) AS signups
      FROM users WHERE created_at > now() - interval '30 days'
      GROUP BY day ORDER BY day
    `),
    pool.query(`SELECT COUNT(DISTINCT user_id) AS active FROM agent_runs WHERE created_at > now() - interval '7 days'`),
    pool.query(`SELECT COALESCE(SUM(amount_kobo), 0) AS total_kobo FROM payments WHERE status = 'success'`),
    pool.query(`SELECT COALESCE(SUM(-amount), 0) AS consumed FROM credits_ledger WHERE amount < 0 AND status != 'refunded'`),
    pool.query(`SELECT COUNT(*) AS total FROM payments WHERE status = 'failed'`)
  ]);

  res.json({
    totalUsers: Number(users.rows[0].total),
    signupsByDay: signupsByDay.rows,
    activeUsersLast7Days: Number(activeUsers.rows[0].active),
    revenueNgn: Number(revenue.rows[0].total_kobo) / 100,
    creditsConsumed: Number(credits.rows[0].consumed),
    failedPayments: Number(failedPayments.rows[0].total)
  });
});

router.get('/top-actions', async (_req, res) => {
  const { rows } = await getPool().query(`
    SELECT action, COUNT(*) AS runs, COALESCE(SUM(credits_spent), 0) AS credits
    FROM agent_runs GROUP BY action ORDER BY runs DESC LIMIT 20
  `);
  res.json({ actions: rows });
});

router.post('/users/:userId/grant-credits', async (req, res) => {
  const amount = Number(req.body?.amount);

  if (!Number.isFinite(amount) || amount <= 0) {
    return res.status(400).json({ message: 'amount must be a positive number.' });
  }

  const balance = await grantCredits(req.params.userId, amount, 'admin_grant');
  res.json({ ok: true, balance });
});

router.post('/users/:userId/ban', async (req, res) => {
  await getPool().query(`UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1`, [req.params.userId]);
  res.json({ ok: true, message: 'Sessions revoked. (Full ban flag not yet modeled — see docs.)' });
});

router.get('/feedback', async (_req, res) => {
  const { rows } = await getPool().query('SELECT id, context, rating, reason, created_at FROM feedback ORDER BY created_at DESC LIMIT 200');
  res.json({ feedback: rows });
});

export default router;
