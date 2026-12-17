import { Router } from 'express';
import { z } from 'zod';
import { getPool } from '../db/pool.js';
import { requireDatabase } from '../middleware/requireDatabase.js';
import { validateBody } from '../middleware/validate.js';
import { rateLimit } from '../middleware/rateLimit.js';
import { requireAuth } from '../middleware/requireAuth.js';
import { hashPassword, verifyPassword } from '../auth/password.js';
import {
  signAccessToken,
  generateRefreshToken,
  hashToken,
  cookieOptions,
  ACCESS_COOKIE_NAME,
  REFRESH_COOKIE_NAME
} from '../auth/tokens.js';
import { sendMail, buildResetPasswordLink, buildVerifyEmailLink } from '../mailer/index.js';
import { grantCredits } from '../billing/ledger.js';
import { PLANS } from '../billing/plans.js';
import crypto from 'crypto';

const router = Router();

router.use(requireDatabase);

const signupSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(8).max(200),
  name: z.string().min(1).max(200).optional(),
  referralCode: z.string().max(40).optional(),
  campusRepCode: z.string().max(40).optional()
});

const loginSchema = z.object({
  email: z.string().email().max(255),
  password: z.string().min(1).max(200)
});

const forgotSchema = z.object({ email: z.string().email().max(255) });
const resetSchema = z.object({ token: z.string().min(10), password: z.string().min(8).max(200) });

function setAuthCookies(res, user) {
  const accessToken = signAccessToken(user);
  const { token: refreshToken, tokenHash, expiresAt } = generateRefreshToken();

  res.cookie(ACCESS_COOKIE_NAME, accessToken, cookieOptions(15 * 60 * 1000));
  res.cookie(REFRESH_COOKIE_NAME, refreshToken, cookieOptions(30 * 24 * 60 * 60 * 1000));

  return { tokenHash, expiresAt };
}

router.post('/signup', rateLimit({ max: 10, windowMs: 60 * 60 * 1000, prefix: 'signup' }), validateBody(signupSchema), async (req, res) => {
  const { email, password, name, referralCode, campusRepCode } = req.body;
  const pool = getPool();

  const existing = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);

  if (existing.rows.length) {
    return res.status(409).json({ message: 'An account with that email already exists.' });
  }

  let referredBy = null;

  if (referralCode) {
    const referrer = await pool.query('SELECT id FROM users WHERE referral_code = $1', [referralCode]);
    referredBy = referrer.rows[0]?.id || null;
  }

  const passwordHash = await hashPassword(password);
  const myReferralCode = crypto.randomBytes(4).toString('hex');

  const { rows } = await pool.query(
    `INSERT INTO users (email, password_hash, name, referral_code, referred_by, campus_rep_code)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, email, name, role`,
    [email.toLowerCase(), passwordHash, name || null, myReferralCode, referredBy, campusRepCode || null]
  );

  const user = rows[0];

  await grantCredits(user.id, PLANS.free.monthlyCredits, 'signup_bonus');

  if (referredBy) {
    await grantCredits(referredBy, 50, 'referral_bonus');
    await pool.query(
      'INSERT INTO referrals (referrer_id, referred_id, code, bonus_credits_awarded) VALUES ($1, $2, $3, 50)',
      [referredBy, user.id, referralCode]
    );
  }

  const verifyToken = crypto.randomBytes(32).toString('hex');
  await pool.query(
    `INSERT INTO email_tokens (user_id, type, token_hash, expires_at)
     VALUES ($1, 'verify_email', $2, now() + interval '2 days')`,
    [user.id, hashToken(verifyToken)]
  );

  try {
    await sendMail({
      to: user.email,
      subject: 'Verify your Suduq Project Agent account',
      text: `Welcome to Suduq! Verify your email: ${buildVerifyEmailLink(verifyToken)}`
    });
  } catch (error) {
    console.error('Failed to send verification email:', error.message);
  }

  const { tokenHash, expiresAt } = setAuthCookies(res, user);
  await pool.query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [user.id, tokenHash, expiresAt]
  );

  return res.status(201).json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

router.post('/login', rateLimit({ max: 20, windowMs: 15 * 60 * 1000, prefix: 'login' }), validateBody(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const pool = getPool();

  const { rows } = await pool.query(
    'SELECT id, email, name, role, password_hash FROM users WHERE email = $1',
    [email.toLowerCase()]
  );

  const user = rows[0];
  const valid = user ? await verifyPassword(password, user.password_hash) : false;

  if (!valid) {
    return res.status(401).json({ message: 'Incorrect email or password.' });
  }

  const { tokenHash, expiresAt } = setAuthCookies(res, user);
  await pool.query(
    'INSERT INTO refresh_tokens (user_id, token_hash, expires_at) VALUES ($1, $2, $3)',
    [user.id, tokenHash, expiresAt]
  );

  return res.json({ user: { id: user.id, email: user.email, name: user.name, role: user.role } });
});

router.post('/logout', async (req, res) => {
  const refreshToken = req.cookies?.[REFRESH_COOKIE_NAME];

  if (refreshToken) {
    try {
      await getPool().query('UPDATE refresh_tokens SET revoked_at = now() WHERE token_hash = $1', [hashToken(refreshToken)]);
    } catch {
      // Best-effort revoke; cookies get cleared regardless.
    }
  }

  res.clearCookie(ACCESS_COOKIE_NAME, { path: '/' });
  res.clearCookie(REFRESH_COOKIE_NAME, { path: '/' });
  return res.json({ ok: true });
});

router.get('/me', requireAuth, async (req, res) => {
  const { rows } = await getPool().query('SELECT id, email, name, role FROM users WHERE id = $1', [req.user.id]);

  if (!rows[0]) {
    return res.status(404).json({ message: 'User not found.' });
  }

  return res.json({ user: rows[0] });
});

router.post('/forgot-password', rateLimit({ max: 5, windowMs: 60 * 60 * 1000, prefix: 'forgot' }), validateBody(forgotSchema), async (req, res) => {
  const { email } = req.body;
  const pool = getPool();
  const { rows } = await pool.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);

  // Always respond the same way whether or not the account exists, to avoid leaking which emails are registered.
  if (rows[0]) {
    const token = crypto.randomBytes(32).toString('hex');
    await pool.query(
      `INSERT INTO email_tokens (user_id, type, token_hash, expires_at)
       VALUES ($1, 'reset_password', $2, now() + interval '1 hour')`,
      [rows[0].id, hashToken(token)]
    );

    try {
      await sendMail({
        to: email,
        subject: 'Reset your Suduq password',
        text: `Reset your password: ${buildResetPasswordLink(token)}`
      });
    } catch (error) {
      console.error('Failed to send reset email:', error.message);
    }
  }

  return res.json({ ok: true, message: 'If that email has an account, a reset link is on its way.' });
});

router.post('/reset-password', rateLimit({ max: 10, windowMs: 60 * 60 * 1000, prefix: 'reset' }), validateBody(resetSchema), async (req, res) => {
  const { token, password } = req.body;
  const pool = getPool();
  const tokenHash = hashToken(token);

  const { rows } = await pool.query(
    `SELECT id, user_id FROM email_tokens
     WHERE token_hash = $1 AND type = 'reset_password' AND used_at IS NULL AND expires_at > now()`,
    [tokenHash]
  );

  const record = rows[0];

  if (!record) {
    return res.status(400).json({ message: 'This reset link is invalid or has expired.' });
  }

  const passwordHash = await hashPassword(password);
  await pool.query('UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2', [passwordHash, record.user_id]);
  await pool.query('UPDATE email_tokens SET used_at = now() WHERE id = $1', [record.id]);
  await pool.query('UPDATE refresh_tokens SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [record.user_id]);

  return res.json({ ok: true });
});

export default router;
