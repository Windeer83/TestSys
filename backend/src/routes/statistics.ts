import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ensureAnonymousUser } from '../middleware/ensureAnonymousUser.js';

export const statisticsRouter = Router();
statisticsRouter.use(ensureAnonymousUser);

statisticsRouter.get('/summary', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const [answerCount, wrongCount, dueWrongCount, sessionCount, latestSession] = await Promise.all([
    prisma.answerRecord.count({ where: { userId } }),
    prisma.wrongQuestion.count({ where: { userId } }),
    prisma.wrongQuestion.count({
      where: {
        userId,
        status: { not: 'mastered' },
        OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: new Date() } }],
      },
    }),
    prisma.practiceSession.count({ where: { userId } }),
    prisma.practiceSession.findFirst({ where: { userId }, orderBy: { startedAt: 'desc' } }),
  ]);

  const accuracy = latestSession ? latestSession.accuracy : 0;
  res.json({
    answerCount,
    wrongCount,
    dueWrongCount,
    sessionCount,
    correctCount: latestSession?.correctCount ?? 0,
    accuracy,
    latestMode: latestSession?.mode ?? null,
    latestTotalCount: latestSession?.totalCount ?? 0,
  });
});
