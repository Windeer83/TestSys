import jwt from 'jsonwebtoken';
import type { Request, Response, NextFunction } from 'express';
import { checkRateLimit, resetRateLimit } from './rateLimit.js';

const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET || process.env.JWT_SECRET;

if (!ADMIN_PASSWORD) {
  console.warn('[admin] ADMIN_PASSWORD is not set; admin login is disabled.');
}

if (!ADMIN_JWT_SECRET) {
  console.warn('[admin] JWT_SECRET is not set; using a development-only fallback secret.');
}

export function authenticateAdmin(username: string, password: string) {
  return Boolean(ADMIN_PASSWORD) && username === ADMIN_USERNAME && password === ADMIN_PASSWORD;
}

export function checkAdminLoginLimit(req: Request, username: string) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  return checkRateLimit(`admin:${ip}:${username}`);
}

export function resetAdminLoginLimit(req: Request, username: string) {
  const ip = req.ip || req.socket.remoteAddress || 'unknown';
  resetRateLimit(`admin:${ip}:${username}`);
}

export function createAdminToken(username: string) {
  return jwt.sign(
    { username, role: 'admin' },
    ADMIN_JWT_SECRET || 'development-only-admin-secret',
    { expiresIn: '30d' }
  );
}

export function adminAuthMiddleware(req: Request, res: Response, next: NextFunction) {
  const auth = req.header('authorization') ?? '';
  const headerToken = req.header('x-admin-token');
  const token = headerToken || (auth.startsWith('Bearer ') ? auth.slice(7) : '');
  if (!token) return res.status(401).json({ message: 'Admin authentication required' });

  try {
    const payload = jwt.verify(token, ADMIN_JWT_SECRET || 'development-only-admin-secret') as {
      role?: string;
      username?: string;
    };
    if (payload.role !== 'admin' || payload.username !== ADMIN_USERNAME) {
      return res.status(401).json({ message: 'Admin authentication required' });
    }
    (req as Request & { adminUsername?: string }).adminUsername = payload.username;
    next();
  } catch {
    return res.status(401).json({ message: 'Admin authentication required' });
  }
}
