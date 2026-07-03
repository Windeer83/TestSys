import { Router } from 'express';
import { prisma } from '../lib/prisma.js';

export const questionRouter = Router();

function serializeQuestion(question: any) {
  return {
    ...question,
    createdAt: typeof question.createdAt === 'bigint' ? question.createdAt.toString() : question.createdAt,
    updatedAt: typeof question.updatedAt === 'bigint' ? question.updatedAt.toString() : question.updatedAt,
  };
}

function normalizeList(value: unknown) {
  if (Array.isArray(value)) return value.map((item) => String(item ?? '').trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean);
  return [];
}

questionRouter.get('/filters', async (_, res) => {
  const questions = await prisma.question.findMany({
    where: { enabled: true },
    select: { knowledgePoint: true, category: true },
  });

  const knowledgePoints = Array.from(new Set(questions.map((q) => q.knowledgePoint?.trim()).filter(Boolean))).sort();
  const categories = Array.from(new Set(questions.map((q) => q.category?.trim()).filter(Boolean))).sort();
  res.json({ knowledgePoints, categories });
});

questionRouter.get('/', async (req, res) => {
  const keyword = String(req.query.keyword ?? '').trim();
  const types = normalizeList(req.query.type);
  const knowledgePoints = normalizeList(req.query.knowledgePoints ?? req.query.knowledgePoint);
  const categories = normalizeList(req.query.categories ?? req.query.category);

  const questions = await prisma.question.findMany({
    where: {
      enabled: true,
      ...(types.length ? { type: { in: types } } : {}),
      ...(knowledgePoints.length ? { knowledgePoint: { in: knowledgePoints } } : {}),
      ...(categories.length ? { category: { in: categories } } : {}),
      ...(keyword
        ? {
            OR: [
              { id: { contains: keyword, mode: 'insensitive' } },
              { stem: { contains: keyword, mode: 'insensitive' } },
              { knowledgePoint: { contains: keyword, mode: 'insensitive' } },
              { category: { contains: keyword, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json(questions.map(serializeQuestion));
});

questionRouter.get('/:id', async (req, res) => {
  const question = await prisma.question.findUnique({ where: { id: req.params.id } });
  if (!question) return res.status(404).json({ message: 'Question not found' });
  res.json(serializeQuestion(question));
});
