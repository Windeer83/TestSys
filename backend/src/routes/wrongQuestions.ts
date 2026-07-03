import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ensureAnonymousUser } from '../middleware/ensureAnonymousUser.js';

export const wrongRouter = Router();
wrongRouter.use(ensureAnonymousUser);

const STATUS_SET = new Set(['unmastered', 'reviewing', 'mastered']);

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
    masteredAt: item.masteredAt instanceof Date ? item.masteredAt.toISOString() : item.masteredAt,
    nextReviewAt: item.nextReviewAt instanceof Date ? item.nextReviewAt.toISOString() : item.nextReviewAt,
    lastWrongAt: item.lastWrongAt instanceof Date ? item.lastWrongAt.toISOString() : item.lastWrongAt,
    updatedAt: item.updatedAt instanceof Date ? item.updatedAt.toISOString() : item.updatedAt,
  };
}

wrongRouter.get('/', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const status = String(req.query.status ?? '').trim();
  const dueOnly = String(req.query.due ?? '') === 'true';

  const items = await prisma.wrongQuestion.findMany({
    where: {
      userId,
      ...(STATUS_SET.has(status) ? { status } : {}),
      ...(dueOnly ? { status: { not: 'mastered' }, OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: new Date() } }] } : {}),
    },
    orderBy: [{ nextReviewAt: 'asc' }, { lastWrongAt: 'desc' }],
    include: { question: true },
  });
  res.json(items.map(serializeWrongItem));
});

wrongRouter.patch('/:id/status', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const status = String(req.body?.status ?? '').trim();
  if (!STATUS_SET.has(status)) {
    return res.status(400).json({ message: 'Invalid wrong question status' });
  }

  const item = await prisma.wrongQuestion.findFirst({ where: { id: req.params.id, userId } });
  if (!item) return res.status(404).json({ message: 'Wrong question not found' });

  const next = await prisma.wrongQuestion.update({
    where: { id: item.id },
    data: {
      status,
      masteredAt: status === 'mastered' ? new Date() : null,
      nextReviewAt: status === 'mastered' ? null : new Date(),
    },
    include: { question: true },
  });
  res.json(serializeWrongItem(next));
});

wrongRouter.delete('/:id', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const item = await prisma.wrongQuestion.findFirst({ where: { id: req.params.id, userId } });
  if (!item) return res.status(404).json({ message: 'Wrong question not found' });
  await prisma.wrongQuestion.delete({ where: { id: req.params.id } });
  res.status(204).send();
});
