import { getPool } from '../db/pool.js';

export class InsufficientCreditsError extends Error {
  constructor(required, available) {
    super(`Insufficient credits: need ${required}, have ${available}.`);
    this.name = 'InsufficientCreditsError';
    this.required = required;
    this.available = available;
  }
}

/**
 * Pure arithmetic, no I/O — this is what the unit tests exercise directly.
 * Throws InsufficientCreditsError if the ledger would go negative.
 */
export function computeNextBalance(currentBalance, amount) {
  const next = currentBalance + amount;

  if (next < 0) {
    throw new InsufficientCreditsError(-amount, currentBalance);
  }

  return next;
}

export async function getBalance(userId, client = getPool()) {
  const { rows } = await client.query(
    'SELECT balance_after FROM credits_ledger WHERE user_id = $1 ORDER BY created_at DESC LIMIT 1',
    [userId]
  );

  return rows[0]?.balance_after ?? 0;
}

/** Deducts credits immediately and records a 'reserved' row. Returns the ledger row id. */
export async function reserveCredits(userId, amount, reason, client = getPool()) {
  if (amount <= 0) {
    throw new Error('reserveCredits amount must be positive.');
  }

  const currentBalance = await getBalance(userId, client);
  const nextBalance = computeNextBalance(currentBalance, -amount);

  const { rows } = await client.query(
    `INSERT INTO credits_ledger (user_id, amount, balance_after, reason, status)
     VALUES ($1, $2, $3, $4, 'reserved')
     RETURNING id`,
    [userId, -amount, nextBalance, reason]
  );

  return rows[0].id;
}

export async function settleCredits(reservationId, client = getPool()) {
  await client.query(
    `UPDATE credits_ledger SET status = 'settled' WHERE id = $1 AND status = 'reserved'`,
    [reservationId]
  );
}

/** Credits the same amount back (as a new ledger row, never mutating history). */
export async function refundCredits(reservationId, client = getPool()) {
  const { rows } = await client.query(
    'SELECT user_id, amount, status FROM credits_ledger WHERE id = $1',
    [reservationId]
  );

  const reservation = rows[0];

  if (!reservation || reservation.status !== 'reserved') {
    return;
  }

  const refundAmount = Math.abs(reservation.amount);
  const currentBalance = await getBalance(reservation.user_id, client);
  const nextBalance = computeNextBalance(currentBalance, refundAmount);

  await client.query(
    `INSERT INTO credits_ledger (user_id, amount, balance_after, reason, status, reference_id)
     VALUES ($1, $2, $3, 'refund', 'refunded', $4)`,
    [reservation.user_id, refundAmount, nextBalance, reservationId]
  );

  await client.query(`UPDATE credits_ledger SET status = 'refunded' WHERE id = $1`, [reservationId]);
}

export async function grantCredits(userId, amount, reason, client = getPool()) {
  const currentBalance = await getBalance(userId, client);
  const nextBalance = computeNextBalance(currentBalance, amount);

  await client.query(
    `INSERT INTO credits_ledger (user_id, amount, balance_after, reason, status)
     VALUES ($1, $2, $3, $4, 'settled')`,
    [userId, amount, nextBalance, reason]
  );

  return nextBalance;
}
