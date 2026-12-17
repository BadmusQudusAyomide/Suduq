import { Router } from 'express';
import crypto from 'crypto';
import { getPool } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { FREE_ACCESS_MODE, PLANS, CREDIT_PACKS } from '../billing/plans.js';
import { initializeTransaction, verifyTransaction, verifyWebhookSignature, isConfigured } from '../billing/paystack.js';
import { grantCredits } from '../billing/ledger.js';

const router = Router();

// Public: pricing is visible without logging in.
router.get('/plans', (_req, res) => {
  res.json({ plans: Object.values(PLANS), creditPacks: Object.values(CREDIT_PACKS), configured: isConfigured(), freeAccessMode: FREE_ACCESS_MODE });
});

router.use('/checkout', requireDatabase, requireAuth, rateLimit({ max: 10, windowMs: 10 * 60 * 1000, prefix: 'checkout' }));

router.post('/checkout/plan/:planKey', async (req, res) => {
  const plan = PLANS[req.params.planKey];

  if (!plan || !plan.priceNgn) {
    return res.status(400).json({ message: 'Unknown or free plan.' });
  }

  const reference = `plan_${plan.key}_${req.user.id}_${crypto.randomBytes(6).toString('hex')}`;

  const data = await initializeTransaction({
    email: req.user.email,
    amountKobo: plan.priceNgn * 100,
    reference,
    callbackUrl: `${process.env.APP_URL || 'http://localhost:5173'}/suduq-project/billing?reference=${reference}`,
    metadata: { kind: 'plan', planKey: plan.key, userId: req.user.id }
  });

  await getPool().query(
    `INSERT INTO payments (user_id, plan_key, amount_kobo, provider_reference, status) VALUES ($1, $2, $3, $4, 'pending')`,
    [req.user.id, plan.key, plan.priceNgn * 100, reference]
  );

  res.json({ authorizationUrl: data.authorization_url, reference });
});

router.post('/checkout/pack/:packKey', async (req, res) => {
  const pack = CREDIT_PACKS[req.params.packKey];

  if (!pack) {
    return res.status(400).json({ message: 'Unknown credit pack.' });
  }

  const reference = `pack_${pack.key}_${req.user.id}_${crypto.randomBytes(6).toString('hex')}`;

  const data = await initializeTransaction({
    email: req.user.email,
    amountKobo: pack.priceNgn * 100,
    reference,
    callbackUrl: `${process.env.APP_URL || 'http://localhost:5173'}/suduq-project/billing?reference=${reference}`,
    metadata: { kind: 'pack', packKey: pack.key, userId: req.user.id }
  });

  await getPool().query(
    `INSERT INTO payments (user_id, credit_pack_key, amount_kobo, provider_reference, status) VALUES ($1, $2, $3, $4, 'pending')`,
    [req.user.id, pack.key, pack.priceNgn * 100, reference]
  );

  res.json({ authorizationUrl: data.authorization_url, reference });
});

router.get('/verify/:reference', requireDatabase, requireAuth, async (req, res) => {
  const result = await applyVerifiedPayment(req.params.reference);
  res.json(result);
});

async function applyVerifiedPayment(reference) {
  const pool = getPool();
  const { rows } = await pool.query('SELECT * FROM payments WHERE provider_reference = $1', [reference]);
  const payment = rows[0];

  if (!payment) {
    return { ok: false, message: 'Unknown payment reference.' };
  }

  if (payment.status === 'success') {
    return { ok: true, alreadyProcessed: true };
  }

  const verification = await verifyTransaction(reference);

  if (verification.status !== 'success') {
    await pool.query(`UPDATE payments SET status = 'failed', raw_payload = $1 WHERE id = $2`, [JSON.stringify(verification), payment.id]);
    return { ok: false, message: 'Payment was not successful.' };
  }

  await pool.query(`UPDATE payments SET status = 'success', raw_payload = $1 WHERE id = $2`, [JSON.stringify(verification), payment.id]);

  if (payment.plan_key) {
    const plan = PLANS[payment.plan_key];
    const periodDays = plan.billingPeriod === 'monthly' ? 30 : 120;

    await pool.query(
      `INSERT INTO subscriptions (user_id, plan_key, provider_reference, current_period_start, current_period_end)
       VALUES ($1, $2, $3, now(), now() + ($4 || ' days')::interval)`,
      [payment.user_id, plan.key, reference, periodDays]
    );
    await grantCredits(payment.user_id, plan.monthlyCredits, `plan_${plan.key}`);
  } else if (payment.credit_pack_key) {
    const pack = CREDIT_PACKS[payment.credit_pack_key];
    await grantCredits(payment.user_id, pack.credits, `pack_${pack.key}`);
  }

  return { ok: true };
}

/**
 * Paystack webhook. Mounted BEFORE express.json() in app.js so req.body here is the raw
 * Buffer — the HMAC signature must be computed over the exact bytes Paystack sent.
 */
export async function paystackWebhookHandler(req, res) {
  const signature = req.headers['x-paystack-signature'];

  if (!verifyWebhookSignature(req.body, signature)) {
    return res.status(401).json({ message: 'Invalid signature.' });
  }

  let event;
  try {
    event = JSON.parse(req.body.toString('utf8'));
  } catch {
    return res.status(400).json({ message: 'Invalid payload.' });
  }

  if (event.event === 'charge.success') {
    try {
      await applyVerifiedPayment(event.data.reference);
    } catch (error) {
      console.error('Webhook processing failed:', error.message);
    }
  }

  // Always 200 quickly so Paystack does not retry a webhook we already understood.
  return res.status(200).json({ received: true });
}

export default router;
