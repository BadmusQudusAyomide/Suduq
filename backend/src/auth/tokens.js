import jwt from 'jsonwebtoken';
import crypto from 'crypto';

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_DAYS = 30;

function getAccessSecret() {
  const secret = process.env.JWT_ACCESS_SECRET;

  if (!secret) {
    throw new Error('JWT_ACCESS_SECRET is not set.');
  }

  return secret;
}

export function signAccessToken(user) {
  return jwt.sign({ sub: user.id, email: user.email, role: user.role }, getAccessSecret(), {
    expiresIn: ACCESS_TOKEN_TTL
  });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, getAccessSecret());
}

/** Refresh tokens are opaque random strings; only their SHA-256 hash is stored. */
export function generateRefreshToken() {
  const token = crypto.randomBytes(48).toString('hex');
  const tokenHash = hashToken(token);
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000);

  return { token, tokenHash, expiresAt };
}

export function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export const ACCESS_COOKIE_NAME = 'sq_access';
export const REFRESH_COOKIE_NAME = 'sq_refresh';

export function cookieOptions(maxAgeMs) {
  const isProduction = process.env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? 'none' : 'lax',
    maxAge: maxAgeMs,
    path: '/'
  };
}
