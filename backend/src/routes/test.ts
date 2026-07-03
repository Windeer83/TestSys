import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ensureAnonymousUser } from '../middleware/ensureAnonymousUser.js';

export const testRouter = Router();
testRouter.use(ensureAnonymousUser);

function serializeQuestion(question: any) {
  return {
    ...question,
    createdAt: typeof question.createdAt === 'bigint' ? question.createdAt.toString() : question.createdAt,
    updatedAt: typeof question.updatedAt === 'bigint' ? question.updatedAt.toString() : question.updatedAt,
  };
}

function serializeSession(session: any) {
  return {
    ...session,
    startedAt: session.startedAt instanceof Date ? session.startedAt.toISOString() : session.startedAt,
    endedAt: session.endedAt instanceof Date ? session.endedAt.toISOString() : session.endedAt,
  };
}

function normalizeList(value: unknown) {
  if (Array.isArray(value)) return value.map((item) => String(item ?? '').trim()).filter(Boolean);
  if (typeof value === 'string') return value.split(',').map((item) => item.trim()).filter(Boolean);
  return [];
}

function shuffled<T>(items: T[]) {
  const next = [...items];
  for (let i = next.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [next[i], next[j]] = [next[j], next[i]];
  }
  return next;
}

function buildQuestionSelection(questions: any[], count: number) {
  return shuffled(questions).slice(0, count).map(serializeQuestion);
}

function normalizeQuestion(question: any) {
  return {
    ...question,
    options: Array.isArray(question.options) ? question.options : [],
    answer: Array.isArray(question.answer) ? question.answer : [],
  };
}

function answerMatches(userAnswer: string[], correctAnswer: string[]) {
  return JSON.stringify([...userAnswer].sort()) === JSON.stringify([...correctAnswer].sort());
}

function nextReviewDate(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function updateWrongQuestionProgress(input: {
  userId: string;
  questionId: string;
  userAnswer: string[];
  isCorrect: boolean;
  answeredAt: Date;
}) {
  if (!input.isCorrect) {
    await prisma.wrongQuestion.upsert({
      where: { userId_questionId: { userId: input.userId, questionId: input.questionId } },
      update: {
        wrongCount: { increment: 1 },
        lastWrongAnswer: input.userAnswer,
        status: 'unmastered',
        masteredAt: null,
        nextReviewAt: nextReviewDate(1),
        lastWrongAt: input.answeredAt,
      },
      create: {
        userId: input.userId,
        questionId: input.questionId,
        wrongCount: 1,
        reviewCount: 0,
        lastWrongAnswer: input.userAnswer,
        status: 'unmastered',
        nextReviewAt: nextReviewDate(1),
        lastWrongAt: input.answeredAt,
      },
    });
    return;
  }

  const wrongItem = await prisma.wrongQuestion.findUnique({
    where: { userId_questionId: { userId: input.userId, questionId: input.questionId } },
  });
  if (!wrongItem || wrongItem.status === 'mastered') return;

  const reviewCount = wrongItem.reviewCount + 1;
  const mastered = reviewCount >= 2;
  await prisma.wrongQuestion.update({
    where: { id: wrongItem.id },
    data: {
      reviewCount,
      status: mastered ? 'mastered' : 'reviewing',
      masteredAt: mastered ? input.answeredAt : null,
      nextReviewAt: mastered ? null : nextReviewDate(3),
    },
  });
}

function analyzeAnswers(answers: any[], questions: any[]) {
  const map = new Map(questions.map((q) => [q.id, q]));
  const records = [] as any[];
  let correctCount = 0;
  let wrongCount = 0;

  for (const item of answers) {
    const question = map.get(item.questionId);
    if (!question) continue;
    const userAnswer = normalizeList(item.answer);
    const correctAnswer = normalizeList(question.answer);
    const isCorrect = answerMatches(userAnswer, correctAnswer);
    if (isCorrect) correctCount += 1;
    else wrongCount += 1;
    records.push({ question, userAnswer, correctAnswer, isCorrect });
  }

  return { correctCount, wrongCount, records };
}

testRouter.get('/random', async (req, res) => {
  const count = Math.max(1, Math.min(100, Number(req.query.count ?? 100)));
  const knowledgePoints = normalizeList(req.query.knowledgePoints ?? req.query.knowledgePoint);
  const categories = normalizeList(req.query.categories ?? req.query.category);
  const singleRatio = Math.max(0, Math.min(100, Number(req.query.singleRatio ?? 50)));
  const multipleRatio = Math.max(0, Math.min(100, Number(req.query.multipleRatio ?? 50)));
  const questions = await prisma.question.findMany({
    where: {
      enabled: true,
      ...(knowledgePoints.length ? { knowledgePoint: { in: knowledgePoints } } : {}),
      ...(categories.length ? { category: { in: categories } } : {}),
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  const filtered = questions.map(normalizeQuestion);
  const singles = filtered.filter((question) => question.type === 'single');
  const multiples = filtered.filter((question) => question.type === 'multiple');
  const totalRatio = Math.max(1, singleRatio + multipleRatio);
  const targetSingles = Math.round((count * singleRatio) / totalRatio);
  const targetMultiples = count - targetSingles;
  const selected = [
    ...buildQuestionSelection(singles, targetSingles),
    ...buildQuestionSelection(multiples, targetMultiples),
  ];

  if (selected.length < count) {
    const usedIds = new Set(selected.map((q) => q.id));
    const remaining = shuffled(filtered).filter((q) => !usedIds.has(q.id));
    selected.push(...remaining.slice(0, count - selected.length).map(serializeQuestion));
  }

  res.json({ questions: selected.slice(0, count) });
});

testRouter.post('/submit', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const startedAt = req.body?.startedAt ? new Date(req.body.startedAt) : new Date();
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const questionIds = answers.map((item: any) => item.questionId).filter(Boolean);
  const questions = await prisma.question.findMany({ where: { id: { in: questionIds } } });
  const { correctCount, wrongCount, records } = analyzeAnswers(answers, questions);

  const totalCount = correctCount + wrongCount;
  const accuracy = totalCount > 0 ? correctCount / totalCount : 0;
  const score = totalCount > 0 ? Number((accuracy * 100).toFixed(2)) : 0;
  const endedAt = new Date();

  const session = await prisma.testSession.create({
    data: {
      userId,
      totalCount,
      correctCount,
      wrongCount,
      score,
      accuracy,
      startedAt,
      endedAt,
      answers,
    },
  });

  if (records.length) {
    await prisma.answerRecord.createMany({
      data: records.map((record) => ({
        userId,
        questionId: record.question.id,
        questionType: record.question.type,
        knowledgePoint: record.question.knowledgePoint,
        userAnswer: record.userAnswer,
        correctAnswer: record.correctAnswer,
        isCorrect: record.isCorrect,
      })),
    });
  }

  for (const record of records) {
    await updateWrongQuestionProgress({
      userId,
      questionId: record.question.id,
      userAnswer: record.userAnswer,
      isCorrect: record.isCorrect,
      answeredAt: endedAt,
    });
  }

  const details = records.map((record) => ({
    question: serializeQuestion(record.question),
    userAnswer: record.userAnswer,
    correctAnswer: record.correctAnswer,
    isCorrect: record.isCorrect,
  }));

  res.json({
    summary: { totalCount, correctCount, wrongCount, score, accuracy },
    session: serializeSession(session),
    details,
  });
});

testRouter.get('/history', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const sessions = await prisma.testSession.findMany({
    where: { userId },
    orderBy: { startedAt: 'desc' },
    take: 20,
  });
  return res.json({ sessions: sessions.map(serializeSession) });
});

testRouter.get('/history/:id', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const session = await prisma.testSession.findFirst({
    where: { id: req.params.id, userId },
  });
  if (!session) return res.status(404).json({ message: 'Test session not found' });
  return res.json({ session: serializeSession(session) });
});
