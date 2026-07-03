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

function matchesKnowledgePoint(question: any, points: string[]) {
  if (!points.length) return true;
  const kp = String(question.knowledgePoint ?? '').trim().replace(/\s+/g, '');
  if (!kp) return false;
  return points.some((point) => {
    const normalized = String(point ?? '').trim().replace(/\s+/g, '');
    if (!normalized) return false;
    return normalized === kp || normalized.includes(kp) || kp.includes(normalized);
  });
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
    const isCorrect = JSON.stringify([...userAnswer].sort()) === JSON.stringify([...correctAnswer].sort());
    if (isCorrect) correctCount += 1; else wrongCount += 1;
    records.push({ question, userAnswer, correctAnswer, isCorrect });
  }

  return { correctCount, wrongCount, records };
}

testRouter.get('/random', async (req, res) => {
  const count = Math.max(1, Math.min(100, Number(req.query.count ?? 100)));
  const knowledgePoints = normalizeList(req.query.knowledgePoints ?? req.query.knowledgePoint);
  const singleRatio = Math.max(0, Math.min(100, Number(req.query.singleRatio ?? 50)));
  const multipleRatio = Math.max(0, Math.min(100, Number(req.query.multipleRatio ?? 50)));
  const questions = await prisma.question.findMany({
    where: { enabled: true },
    orderBy: { createdAt: 'desc' },
  });

  const filtered = questions.map(normalizeQuestion).filter((question) => matchesKnowledgePoint(question, knowledgePoints));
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

  const payload = selected.slice(0, count);
  console.log('[test/random]', { count, knowledgePoints, singleRatio, multipleRatio, total: payload.length, singles: payload.filter((q) => q.type === 'single').length, multiples: payload.filter((q) => q.type === 'multiple').length });
  res.json({ questions: payload });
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

  let session: any = null;
  try {
    session = await prisma.testSession.create({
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
  } catch (error: any) {
    console.warn('testSession unavailable, falling back to practiceSession', error?.code ?? error?.message ?? error);
    session = await prisma.practiceSession.create({
      data: {
        userId,
        mode: 'test',
        totalCount,
        correctCount,
        wrongCount,
        accuracy,
        startedAt,
        endedAt,
      },
    });
  }

  for (const record of records) {
    if (record.isCorrect) continue;
    await prisma.wrongQuestion.upsert({
      where: { userId_questionId: { userId, questionId: record.question.id } },
      update: {
        wrongCount: { increment: 1 },
        lastWrongAnswer: record.userAnswer,
        status: 'unmastered',
        lastWrongAt: endedAt,
      },
      create: {
        userId,
        questionId: record.question.id,
        wrongCount: 1,
        lastWrongAnswer: record.userAnswer,
        status: 'unmastered',
        lastWrongAt: endedAt,
      },
    });
  }

  res.json({ summary: { totalCount, correctCount, wrongCount, score, accuracy }, session: serializeSession(session) });
});

testRouter.get('/history', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  try {
    const sessions = await prisma.testSession.findMany({
      where: { userId },
      orderBy: { startedAt: 'desc' },
      take: 20,
    });
    return res.json({ sessions: sessions.map(serializeSession) });
  } catch (error: any) {
    console.warn('testSession unavailable, falling back to practiceSession', error?.code ?? error?.message ?? error);
    const sessions = await prisma.practiceSession.findMany({
      where: { userId, mode: 'test' },
      orderBy: { startedAt: 'desc' },
      take: 20,
    });
    return res.json({ sessions: sessions.map(serializeSession) });
  }
});
