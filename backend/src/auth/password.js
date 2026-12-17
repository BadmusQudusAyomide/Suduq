import bcrypt from 'bcryptjs';

const SALT_ROUNDS = 12;

// Using bcryptjs (pure JS) instead of argon2 — argon2 needs native build tooling,
// which this deployment target (and this dev sandbox) may not have. Documented
// in docs/SUDUQ_PROJECT_AGENT.md.

export async function hashPassword(password) {
  return bcrypt.hash(password, SALT_ROUNDS);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}
