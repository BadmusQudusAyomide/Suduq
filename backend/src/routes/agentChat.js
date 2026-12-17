import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { loadOwnedProject } from '../middleware/loadProject.js';
import { validateBody } from '../middleware/validate.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { runAgentTurn } from '../agent/loop.js';
import { reserveCredits, settleCredits, refundCredits, getBalance, InsufficientCreditsError } from '../billing/ledger.js';
import { FREE_ACCESS_MODE, getCreditCost, DAILY_HARD_CAP_PER_USER, GLOBAL_DAILY_SPEND_CAP } from '../billing/plans.js';

const router = Router({ mergeParams: true });

router.use(requireDatabase);
router.use(requireAuth);
router.use(loadOwnedProject);
router.use(rateLimit({ max: 60, windowMs: 10 * 60 * 1000, prefix: 'agent-chat' }));

router.get('/history', async (req, res) => {
  const { rows } = await getPool().query(
    `SELECT id, role, content, citations, chapter_id, created_at
     FROM agent_chat_messages
     WHERE user_id = $1 AND project_id = $2
     ORDER BY created_at DESC LIMIT 100`,
    [req.user.id, req.project.id]
  );
  res.json({ messages: rows.reverse() });
});

const chatSchema = z.object({
  message: z.string().min(1).max(8000),
  quickAction: z
    .enum(['review_chapter', 'check_references', 'improve_selection', 'find_gaps', 'prepare_viva', 'plan_week', 'ask_sources', 'check_claims'])
    .optional(),
  chapterId: z.string().uuid().optional()
});

const QUICK_ACTION_CREDIT_KEY = {
  review_chapter: 'chapter_review',
  check_references: 'consistency_check',
  improve_selection: 'rewrite_selection',
  find_gaps: 'consistency_check',
  prepare_viva: 'viva_questions',
  plan_week: 'timeline_plan',
  ask_sources: 'source_answer',
  check_claims: 'source_claim_check'
};

const MAX_CONCURRENT_AGENT_JOBS = Number(process.env.AGENT_MAX_CONCURRENT) || 3;
let activeAgentJobs = 0;

function acquireAgentSlot() {
  if (activeAgentJobs >= MAX_CONCURRENT_AGENT_JOBS) {
    return false;
  }
  activeAgentJobs += 1;
  return true;
}

function releaseAgentSlot() {
  activeAgentJobs = Math.max(0, activeAgentJobs - 1);
}

let globalSpendToday = { day: '', amount: 0 };

function todayKey() {
  return new Date().toISOString().slice(0, 10);
}

function trackGlobalSpend(amount) {
  const key = todayKey();
  if (globalSpendToday.day !== key) {
    globalSpendToday = { day: key, amount: 0 };
  }
  globalSpendToday.amount += amount;
  return globalSpendToday.amount;
}

router.post('/', validateBody(chatSchema), async (req, res) => {
  const { message, quickAction, chapterId } = req.body;
  const pool = getPool();
  const creditCostKey = quickAction ? QUICK_ACTION_CREDIT_KEY[quickAction] : 'chat_message';
  const cost = FREE_ACCESS_MODE ? 0 : getCreditCost(creditCostKey);

  const { rows: dailyRows } = await pool.query(
    `SELECT COALESCE(SUM(-amount), 0) AS spent FROM credits_ledger
     WHERE user_id = $1 AND amount < 0 AND created_at > now() - interval '1 day'`,
    [req.user.id]
  );

  if (Number(dailyRows[0].spent) + cost > DAILY_HARD_CAP_PER_USER) {
    return res.status(429).json({ message: 'You have hit your daily usage cap. It resets in a few hours.' });
  }

  if (trackGlobalSpend(0) + cost > GLOBAL_DAILY_SPEND_CAP) {
    console.warn(`Global daily credit cap reached (${GLOBAL_DAILY_SPEND_CAP}).`);
    return res.status(503).json({ message: 'High demand right now — please try again in a few minutes.' });
  }

  let reservationId;

  try {
    if (cost > 0) reservationId = await reserveCredits(req.user.id, cost, creditCostKey);
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return res.status(402).json({ message: 'Not enough credits for this action. Top up or upgrade to continue.' });
    }
    throw error;
  }

  if (!acquireAgentSlot()) {
    if (reservationId) await refundCredits(reservationId);
    res.setHeader('Retry-After', '5');
    return res.status(503).json({
      message: 'The agent is busy right now. Please try again in a moment.',
      retryAfterSeconds: 5
    });
  }

  res.status(200);
  res.setHeader('Content-Type', 'application/x-ndjson');
  res.setHeader('Cache-Control', 'no-cache');

  const controller = new AbortController();
  let aborted = false;

  res.on('close', () => {
    if (!res.writableEnded) {
      aborted = true;
      controller.abort();
    }
  });

  const { rows: savedMessages } = await pool.query(
    `SELECT role, content FROM agent_chat_messages
     WHERE user_id = $1 AND project_id = $2
     ORDER BY created_at DESC LIMIT 30`,
    [req.user.id, req.project.id]
  );
  let history = savedMessages.reverse();
  if (chapterId) {
    const { rows } = await pool.query('SELECT title FROM chapters WHERE id = $1 AND project_id = $2', [chapterId, req.project.id]);
    if (rows[0]) {
      history.push({ role: 'user', content: `(Context: the student is currently looking at the chapter "${rows[0].title}", id ${chapterId}.)` });
      history.push({ role: 'assistant', content: 'Noted.' });
    }
  }

  try {
    await pool.query(
      `INSERT INTO agent_chat_messages (user_id, project_id, chapter_id, role, content)
       VALUES ($1, $2, $3, 'user', $4)`,
      [req.user.id, req.project.id, chapterId || null, message]
    );

    const result = await runAgentTurn({
      project: req.project,
      userMessage: message,
      history,
      signal: controller.signal,
      modelTier: quickAction ? 'strong' : 'fast',
      onEvent: (event) => {
        if (!aborted) {
          res.write(`${JSON.stringify(event)}\n`);
        }
      }
    });

    if (aborted) {
      if (reservationId) await refundCredits(reservationId);
      return res.end();
    }

    if (reservationId) await settleCredits(reservationId);
    trackGlobalSpend(cost);
    const balance = await getBalance(req.user.id);

    await pool.query(
      `INSERT INTO agent_runs (project_id, user_id, action, model, tool_calls, credits_spent, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'ok')`,
      [req.project.id, req.user.id, quickAction || 'chat', quickAction ? 'strong' : 'fast', result.toolCalls, cost]
    );

    await pool.query(
      `INSERT INTO agent_chat_messages (user_id, project_id, chapter_id, role, content, citations)
       VALUES ($1, $2, $3, 'assistant', $4, $5)`,
      [req.user.id, req.project.id, chapterId || null, result.text, JSON.stringify(result.citations || [])]
    );

    const suggestions = chapterId
      ? (await pool.query(
        `SELECT id, chapter_id, anchor_start, anchor_end, original_text, proposed_text, reason, created_at
         FROM suggestions WHERE project_id = $1 AND chapter_id = $2 AND status = 'pending' ORDER BY created_at`,
        [req.project.id, chapterId]
      )).rows
      : [];
    res.write(`${JSON.stringify({ type: 'final', text: result.text, citations: result.citations || [], suggestions, creditsSpent: cost, balance, usedFallback: result.usedFallback })}\n`);
    return res.end();
  } catch (error) {
    if (reservationId) await refundCredits(reservationId);

    if (error?.name === 'AbortError' || aborted) {
      return res.end();
    }

    console.error('Agent turn failed:', error.message);

    await pool.query(
      `INSERT INTO agent_runs (project_id, user_id, action, status, error_message)
       VALUES ($1, $2, $3, 'failed', $4)`,
      [req.project.id, req.user.id, quickAction || 'chat', error.message?.slice(0, 500)]
    );

    if (res.headersSent) {
      res.write(`${JSON.stringify({ type: 'error', message: 'The agent ran into a problem. Your credits were refunded.' })}\n`);
      return res.end();
    }

    return res.status(502).json({ message: 'The agent ran into a problem. Your credits were refunded.' });
  } finally {
    releaseAgentSlot();
  }
});

router.get('/activity', async (req, res) => {
  const { rows } = await getPool().query(
    'SELECT action, model, tool_calls, credits_spent, status, created_at FROM agent_runs WHERE project_id = $1 ORDER BY created_at DESC LIMIT 100',
    [req.project.id]
  );
  res.json({ runs: rows });
});

export default router;
