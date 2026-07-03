import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ensureAnonymousUser } from '../middleware/ensureAnonymousUser.js';

export const practiceRouter = Router();
practiceRouter.use(ensureAnonymousUser);

function serializeQuestion(question: any) {
  return {
    ...question,
    createdAt: typeof question.createdAt === 'bigint' ? question.createdAt.toString() : question.createdAt,
    updatedAt: typeof question.updatedAt === 'bigint' ? question.updatedAt.toString() : question.updatedAt,
  };
}

function serializeQuestions(questions: any[]) {
  return questions.map(serializeQuestion);
}

function shuffle<T>(items: T[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function normalizeList(value: unknown) {
  if (Array.isArray(value)) return value.map((item) => String(item ?? '').trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean);
  return [];
}

practiceRouter.get('/random', async (req, res) => {
  const knowledgePoints = normalizeList(req.query.knowledgePoints ?? req.query.knowledgePoint);
  const questions = await prisma.question.findMany({
    where: { enabled: true },
    orderBy: { createdAt: 'desc' },
  });
  const filtered = knowledgePoints.length ? questions.filter((question) => knowledgePoints.includes(String(question.knowledgePoint ?? '').trim())) : questions;
  console.log('[practice/random]', { knowledgePoints, total: filtered.length });
  res.json({ questions: serializeQuestions(shuffle(filtered)) });
});

practiceRouter.post('/submit', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const questionIds = answers.map((item: any) => item.questionId).filter(Boolean);
  const questions = await prisma.question.findMany({ where: { id: { in: questionIds } } });
  const questionMap = new Map(questions.map((q) => [q.id, q]));

  let correctCount = 0;
  let wrongCount = 0;
  const records = [] as any[];
  const endedAt = new Date();

  for (const item of answers) {
    const question = questionMap.get(item.questionId);
    if (!question) continue;
    const userAnswer = Array.isArray(item.answer) ? item.answer : [];
    const correctAnswer = Array.isArray(question.answer) ? question.answer : [];
    const isCorrect = JSON.stringify([...userAnswer].sort()) === JSON.stringify([...correctAnswer].sort());

    if (isCorrect) correctCount += 1;
    else wrongCount += 1;

    records.push({
      userId,
      questionId: question.id,
      questionType: question.type,
      knowledgePoint: question.knowledgePoint,
      userAnswer,
      correctAnswer,
      isCorrect,
    });
  }

  if (records.length) {
    await prisma.answerRecord.createMany({ data: records });

    for (const record of records) {
      if (record.isCorrect) continue;
      await prisma.wrongQuestion.upsert({
        where: { userId_questionId: { userId, questionId: record.questionId } },
        update: {
          wrongCount: { increment: 1 },
          lastWrongAnswer: record.userAnswer,
          status: 'unmastered',
          lastWrongAt: endedAt,
        },
        create: {
          userId,
          questionId: record.questionId,
          wrongCount: 1,
          lastWrongAnswer: record.userAnswer,
          status: 'unmastered',
          lastWrongAt: endedAt,
        },
      });
    }

    const sessionTotal = records.length;
    const accuracy = sessionTotal === 0 ? 0 : correctCount / sessionTotal;
    await prisma.practiceSession.create({
      data: {
        userId,
        mode: 'random',
        totalCount: sessionTotal,
        correctCount,
        wrongCount,
        accuracy,
        endedAt,
      },
    });
  }

  res.json({ summary: { correctCount, wrongCount } });
});