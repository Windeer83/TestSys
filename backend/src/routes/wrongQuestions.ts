import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ensureAnonymousUser } from '../middleware/ensureAnonymousUser.js';

export const wrongRouter = Router();
wrongRouter.use(ensureAnonymousUser);

function serializeQuestion(question: any) {
  return {
    ...question,
    createdAt: typeof question.createdAt === 'bigint' ? question.createdAt.toString() : question.createdAt,
    updatedAt: typeof question.updatedAt === 'bigint' ? question.updatedAt.toString() : question.updatedAt,
  };
}

function serializeWrongItem(item: any) {
  return {
    ...item,
    question: item.question ? serializeQuestion(item.question) : null,
    lastWrongAt: item.lastWrongAt instanceof Date ? item.lastWrongAt.toISOString() : item.lastWrongAt,
    updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : item.updatedAt,
  };
}

wrongRouter.get('/', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const items = await prisma.wrongQuestion.findMany({
    where: { userId },
    orderBy: { lastWrongAt: 'desc' },
    include: { question: true },
  });
  res.json(items.map(serializeWrongItem));
});

wrongRouter.delete('/:id', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const item = await prisma.wrongQuestion.findFirst({ where: { id: req.params.id, userId } });
  if (!item) return res.status(404).json({ message: 'Wrong question not found' });
  await prisma.wrongQuestion.delete({ where: { id: req.params.id } });
  res.status(204).send();
});
