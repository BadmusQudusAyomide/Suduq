// Generic hand-rolled limiter, same pattern as the paraphraser's — a shared
// in-memory Map keyed by a caller-supplied prefix, with periodic cleanup.

const store = new Map();

setInterval(() => {
  const now = Date.now();

  for (const [key, entry] of store) {
    if (now > entry.resetAt) {
      store.delete(key);
    }
  }
}, 5 * 60 * 1000).unref();

export function checkLimit(key, max, windowMs) {
  const now = Date.now();
  const entry = store.get(key);

  if (!entry || now > entry.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true };
  }

  if (entry.count >= max) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((entry.resetAt - now) / 1000)) };
  }

  entry.count += 1;
  return { allowed: true };
}

/** Express middleware factory. keyFn(req) picks the bucket key (defaults to IP). */
export function rateLimit({ max, windowMs, prefix = 'rl', keyFn = (req) => req.ip }) {
  return (req, res, next) => {
    const result = checkLimit(`${prefix}:${keyFn(req)}`, max, windowMs);

    if (!result.allowed) {
      res.setHeader('Retry-After', String(result.retryAfterSeconds));
      return res.status(429).json({
        message: 'Too many requests. Please wait a moment and try again.',
        retryAfterSeconds: result.retryAfterSeconds
      });
    }

    return next();
  };
}
