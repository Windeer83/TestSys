import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma.js';
import { verifyUserToken } from '../lib/userAuth.js';

export async function ensureAnonymousUser(req: Request, res: Response, next: NextFunction) {
  const auth = req.header('authorization') ?? '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7) : '';
  let userId = req.header('x-anonymous-user-id');

  if (token) {
    try {
      const payload = verifyUserToken(token);
      userId = payload.userId;
      (req as Request & { authenticatedUsername?: string }).authenticatedUsername = payload.username;
    } catch {
      return res.status(401).json({ message: 'User authentication required' });
    }
  }

  if (!userId) {
    return res.status(400).json({ message: 'Missing user identity' });
  }

  await prisma.anonymousUser.upsert({
    where: { id: userId },
    update: { lastActiveAt: new Date() },
    create: { id: userId },
  });

  (req as Request & { anonymousUserId?: string }).anonymousUserId = userId;
  next();
}
