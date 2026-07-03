import { Router } from 'express';
import { authenticateAdmin, createAdminToken } from '../lib/adminAuth.js';

export const adminAuthRouter = Router();

adminAuthRouter.post('/login', (req, res) => {
  const username = String(req.body?.username ?? '').trim();
  const password = String(req.body?.password ?? '').trim();
  if (!authenticateAdmin(username, password)) {
    return res.status(401).json({ message: 'Invalid credentials' });
  }
  const token = createAdminToken(username);
  res.json({ token, username });
});
