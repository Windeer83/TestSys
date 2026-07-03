import type { Request, Response, NextFunction } from 'express';
import { prisma } from '../lib/prisma.js';

export async function ensureAnonymousUser(req: Request, res: Response, next: NextFunction) {
  const userId = req.header('x-anonymous-user-id');
  if (!userId) {
    return res.status(400).json({ message: 'Missing x-anonymous-user-id header' });
  }

  await prisma.anonymousUser.upsert({
    where: { id: userId },
    update: { lastActiveAt: new Date() },
    create: { id: userId },
  });

  (req as Request & { anonymousUserId?: string }).anonymousUserId = userId;
  next();
}
