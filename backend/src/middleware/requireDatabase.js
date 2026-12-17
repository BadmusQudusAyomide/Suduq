import { isDatabaseConfigured } from '../db/pool.js';

export function requireDatabase(req, res, next) {
  if (!isDatabaseConfigured()) {
    return res.status(503).json({
      message: 'The Suduq Project Agent is not fully configured on this server yet (missing DATABASE_URL).'
    });
  }

  return next();
}
