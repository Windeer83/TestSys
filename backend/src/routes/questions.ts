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

questionRouter.get('/', async (_, res) => {
  const questions = await prisma.question.findMany({
    where: { enabled: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json(questions.map(serializeQuestion));
});

questionRouter.get('/:id', async (req, res) => {
  const question = await prisma.question.findUnique({ where: { id: req.params.id } });
  if (!question) return res.status(404).json({ message: 'Question not found' });
  res.json(serializeQuestion(question));
});
