import { ACCESS_COOKIE_NAME, verifyAccessToken } from '../auth/tokens.js';

export function requireAuth(req, res, next) {
  const token = req.cookies?.[ACCESS_COOKIE_NAME];

  if (!token) {
    return res.status(401).json({ message: 'Please sign in to continue.' });
  }

  try {
    const payload = verifyAccessToken(token);
    req.user = { id: payload.sub, email: payload.email, role: payload.role };
    return next();
  } catch {
    return res.status(401).json({ message: 'Your session has expired. Please sign in again.' });
  }
}

export function requireAdmin(req, res, next) {
  const adminEmails = (process.env.ADMIN_EMAILS || '').split(',').map((value) => value.trim().toLowerCase());

  if (req.user?.role !== 'admin' && !adminEmails.includes((req.user?.email || '').toLowerCase())) {
    return res.status(403).json({ message: 'Admins only.' });
  }

  return next();
}
