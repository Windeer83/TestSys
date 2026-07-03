import { Router } from 'express';
import { authenticateAdmin, checkAdminLoginLimit, createAdminToken, resetAdminLoginLimit } from '../lib/adminAuth.js';

export const adminAuthRouter = Router();

adminAuthRouter.post('/login', (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '').trim();
  const limit = checkAdminLoginLimit(req, username || 'empty');

  if (!limit.allowed) {
    return res.status(429).json({
      message: 'Too many login attempts',
      retryAfterSeconds: Math.ceil(limit.retryAfterMs / 1000),
    });
  }

  if (!authenticateAdmin(username, password)) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }

  resetAdminLoginLimit(req, username);
  const token = createAdminToken(username);
  res.json({ token, username });
});
