import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { ensureAnonymousUser } from '../middleware/ensureAnonymousUser.js';

export const practiceRouter = Router();
practiceRouter.use(ensureAnonymousUser);

type AnswerRecordDraft = {
  userId: string;
  questionId: string;
  questionType: string;
  knowledgePoint: string | null;
  userAnswer: string[];
  correctAnswer: string[];
  isCorrect: boolean;
};

function serializeQuestion(question: any) {
  return {
    ...question,
    createdAt: typeof question.createdAt === 'bigint' ? question.createdAt.toString() : question.createdAt,
    updatedAt: typeof question.updatedAt === 'bigint' ? question.updatedAt.toString() : question.updatedAt,
  };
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

function clampCount(value: unknown, fallback = 20) {
  const count = Number(value ?? fallback);
  if (!Number.isFinite(count)) return fallback;
  return Math.max(1, Math.min(100, Math.floor(count)));
}

function answerMatches(userAnswer: string[], correctAnswer: string[]) {
  return JSON.stringify([...userAnswer].sort()) === JSON.stringify([...correctAnswer].sort());
}

function nextReviewDate(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

async function updateWrongQuestionProgress(record: AnswerRecordDraft, answeredAt: Date) {
  if (!record.isCorrect) {
    await prisma.wrongQuestion.upsert({
      where: { userId_questionId: { userId: record.userId, questionId: record.questionId } },
      update: {
        wrongCount: { increment: 1 },
        lastWrongAnswer: record.userAnswer,
        status: 'unmastered',
        masteredAt: null,
        nextReviewAt: nextReviewDate(1),
        lastWrongAt: answeredAt,
      },
      create: {
        userId: record.userId,
        questionId: record.questionId,
        wrongCount: 1,
        reviewCount: 0,
        lastWrongAnswer: record.userAnswer,
        status: 'unmastered',
        nextReviewAt: nextReviewDate(1),
        lastWrongAt: answeredAt,
      },
    });
    return;
  }

  const wrongItem = await prisma.wrongQuestion.findUnique({
    where: { userId_questionId: { userId: record.userId, questionId: record.questionId } },
  });
  if (!wrongItem || wrongItem.status === 'mastered') return;

  const reviewCount = wrongItem.reviewCount + 1;
  const mastered = reviewCount >= 2;
  await prisma.wrongQuestion.update({
    where: { id: wrongItem.id },
    data: {
      reviewCount,
      status: mastered ? 'mastered' : 'reviewing',
      masteredAt: mastered ? answeredAt : null,
      nextReviewAt: mastered ? null : nextReviewDate(3),
    },
  });
}

practiceRouter.get('/random', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const count = clampCount(req.query.count, 20);
  const mode = String(req.query.mode ?? 'random');
  const types = normalizeList(req.query.type).filter((type) => type === 'single' || type === 'multiple');
  const knowledgePoints = normalizeList(req.query.knowledgePoints ?? req.query.knowledgePoint);
  const categories = normalizeList(req.query.categories ?? req.query.category);
  const baseQuestionWhere = {
    enabled: true,
    ...(types.length ? { type: { in: types } } : {}),
    ...(knowledgePoints.length ? { knowledgePoint: { in: knowledgePoints } } : {}),
    ...(categories.length ? { category: { in: categories } } : {}),
  };

  if (mode === 'wrong' || mode === 'review') {
    const dueOnly = mode === 'review';
    const wrongItems = await prisma.wrongQuestion.findMany({
      where: {
        userId,
        status: { not: 'mastered' },
        ...(dueOnly ? { OR: [{ nextReviewAt: null }, { nextReviewAt: { lte: new Date() } }] } : {}),
        question: baseQuestionWhere,
      },
      include: { question: true },
      orderBy: [{ nextReviewAt: 'asc' }, { lastWrongAt: 'desc' }],
      take: Math.max(count * 3, count),
    });

    const questions = shuffle(wrongItems.map((item) => item.question)).slice(0, count).map(serializeQuestion);
    return res.json({ questions, mode });
  }

  const questions = await prisma.question.findMany({
    where: baseQuestionWhere,
    orderBy: { createdAt: 'desc' },
    take: 500,
  });
  res.json({ questions: shuffle(questions).slice(0, count).map(serializeQuestion), mode });
});

practiceRouter.post('/submit', async (req, res) => {
  const userId = (req as any).anonymousUserId as string;
  const mode = String(req.body?.mode ?? 'random');
  const answers = Array.isArray(req.body?.answers) ? req.body.answers : [];
  const questionIds = answers.map((item: any) => item.questionId).filter(Boolean);
  const questions = await prisma.question.findMany({ where: { id: { in: questionIds } } });
  const questionMap = new Map(questions.map((q) => [q.id, q]));

  let correctCount = 0;
  let wrongCount = 0;
  const records: AnswerRecordDraft[] = [];
  const details = [] as any[];
  const endedAt = new Date();

  for (const item of answers) {
    const question = questionMap.get(item.questionId);
    if (!question) continue;
    const userAnswer = normalizeList(item.answer);
    const correctAnswer = normalizeList(question.answer);
    const isCorrect = answerMatches(userAnswer, correctAnswer);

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
    details.push({
      question: serializeQuestion(question),
      userAnswer,
      correctAnswer,
      isCorrect,
    });
  }

  if (records.length) {
    await prisma.answerRecord.createMany({ data: records });

    for (const record of records) {
      await updateWrongQuestionProgress(record, endedAt);
    }

    const sessionTotal = records.length;
    const accuracy = sessionTotal === 0 ? 0 : correctCount / sessionTotal;
    await prisma.practiceSession.create({
      data: {
        userId,
        mode,
        totalCount: sessionTotal,
        correctCount,
        wrongCount,
        accuracy,
        endedAt,
      },
    });
  }

  res.json({ summary: { correctCount, wrongCount, totalCount: records.length }, details });
});
