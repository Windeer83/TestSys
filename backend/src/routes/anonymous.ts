import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

export const anonymousRouter = Router();

anonymousRouter.post('/session', async (req, res) => {
  const userId = req.body?.userId;
  if (!userId) {
    return res.status(400).json({ message: 'userId is required' });
  }

  const user = await prisma.anonymousUser.upsert({
    where: { id: userId },
    update: { lastActiveAt: new Date() },
    create: { id: userId },
  });

  res.json({ userId: user.id });
});
