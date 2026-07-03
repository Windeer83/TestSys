import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { adminAuthMiddleware } from '../lib/adminAuth.js';

export const adminRouter = Router();
adminRouter.use(adminAuthMiddleware);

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

function normalizeQuestionPayload(body: any) {
  const id = String(body?.id ?? '').trim();
  const stem = String(body?.stem ?? '').trim();
  const type = body?.type === 'multiple' ? 'multiple' : 'single';
  const options = Array.isArray(body?.options)
    ? body.options
        .map((option: any) => ({
          id: String(option?.id ?? '').trim(),
          text: String(option?.text ?? '').trim(),
        }))
        .filter((option: any) => option.id && option.text)
    : [];
  const answer = Array.isArray(body?.answer)
    ? body.answer.map((item: any) => String(item ?? '').trim()).filter(Boolean)
    : [];
  const knowledgePoint = body?.knowledgePoint ? String(body.knowledgePoint).trim() : null;
  const enabled = body?.enabled !== false;

  return { id, stem, type, options, answer, knowledgePoint, enabled };
}

function parseImportItems(body: any) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.questions)) return body.questions;
  return [];
}

adminRouter.get('/questions', async (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.max(1, Math.min(50, Number(req.query.limit ?? 10)));
  const skip = (page - 1) * limit;
  const [total, questions] = await Promise.all([
    prisma.question.count(),
    prisma.question.findMany({ orderBy: { createdAt: 'desc' }, skip, take: limit }),
  ]);
  res.json({ questions: serializeQuestions(questions), total, page, limit });
});

adminRouter.post('/questions', async (req, res) => {
  const payload = normalizeQuestionPayload(req.body);
  if (!payload.id || !payload.stem || payload.options.length < 2 || payload.answer.length === 0) {
    return res.status(400).json({ message: 'Invalid question payload' });
  }

  const now = BigInt(Date.now());
  try {
    const question = await prisma.question.create({
      data: {
        id: payload.id,
        stem: payload.stem,
        type: payload.type,
        options: payload.options,
        answer: payload.answer,
        knowledgePoint: payload.knowledgePoint,
        enabled: payload.enabled,
        createdAt: now,
        updatedAt: now,
      },
    });

    res.status(201).json(serializeQuestion(question));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ message: 'Question id already exists' });
    }
    throw error;
  }
});

adminRouter.put('/questions/:id', async (req, res) => {
  const payload = normalizeQuestionPayload(req.body);
  const id = req.params.id;
  if (!payload.stem || payload.options.length < 2 || payload.answer.length === 0) {
    return res.status(400).json({ message: 'Invalid question payload' });
  }

  const question = await prisma.question.update({
    where: { id },
    data: {
      stem: payload.stem,
      type: payload.type,
      options: payload.options,
      answer: payload.answer,
      knowledgePoint: payload.knowledgePoint,
      enabled: payload.enabled,
      updatedAt: BigInt(Date.now()),
    },
  });

  res.json(serializeQuestion(question));
});



adminRouter.delete('/questions/:id', async (req, res) => {
  const id = req.params.id;
  try {
    const existed = await prisma.question.findUnique({ where: { id } });
    if (!existed) {
      return res.status(404).json({ message: 'Question not found' });
    }

    await prisma.$transaction([
      prisma.answerRecord.deleteMany({ where: { questionId: id } }),
      prisma.wrongQuestion.deleteMany({ where: { questionId: id } }),
      prisma.question.delete({ where: { id } }),
    ]);
    res.status(204).send();
  } catch (error) {
    console.error('Delete failed', error);
    return res.status(500).json({ message: 'Delete failed' });
  }
});

adminRouter.delete('/questions/bulk', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((id: any) => String(id ?? '').trim()).filter(Boolean) : [];
  if (ids.length === 0) {
    return res.status(400).json({ message: 'ids is required' });
  }

  try {
    const existing = await prisma.question.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const existingIds = existing.map((item) => item.id);
    if (existingIds.length === 0) {
      return res.status(404).json({ message: 'Question not found' });
    }

    const [answerDeleted, wrongDeleted, questionDeleted] = await prisma.$transaction([
      prisma.answerRecord.deleteMany({ where: { questionId: { in: existingIds } } }),
      prisma.wrongQuestion.deleteMany({ where: { questionId: { in: existingIds } } }),
      prisma.question.deleteMany({ where: { id: { in: existingIds } } }),
    ]);

    res.json({
      deletedCount: questionDeleted.count,
      requestedCount: ids.length,
      deletedIds: existingIds,
      missingIds: ids.filter((id: string) => !existingIds.includes(id)),
      relatedDeleted: {
        answerRecords: answerDeleted.count,
        wrongQuestions: wrongDeleted.count,
      },
    });
  } catch (error) {
    console.error('Bulk delete failed', error);
    return res.status(500).json({ message: 'Bulk delete failed' });
  }
});

adminRouter.patch('/questions/:id/toggle', async (req, res) => {
  const current = await prisma.question.findUnique({ where: { id: req.params.id } });
  if (!current) return res.status(404).json({ message: 'Question not found' });

  const question = await prisma.question.update({
    where: { id: req.params.id },
    data: { enabled: !current.enabled, updatedAt: BigInt(Date.now()) },
  });

  res.json(question);
});

adminRouter.post('/questions/import', async (req, res) => {
  const items = parseImportItems(req.body);
  if (items.length === 0) {
    return res.status(400).json({ message: 'Import payload must be an array or { questions: [] }' });
  }

  const now = BigInt(Date.now());
  const normalized = items.map(normalizeQuestionPayload);
  const data = normalized
    .filter((q: ReturnType<typeof normalizeQuestionPayload>) => q.id && q.stem && q.options.length >= 2 && q.answer.length > 0)
    .map((q: ReturnType<typeof normalizeQuestionPayload>) => ({
      id: q.id,
      stem: q.stem,
      type: q.type,
      options: q.options,
      answer: q.answer,
      knowledgePoint: q.knowledgePoint,
      enabled: q.enabled,
      createdAt: now,
      updatedAt: now,
    }));

  if (data.length === 0) {
    return res.status(400).json({ message: 'No valid questions found in import file' });
  }

  const importedIds: string[] = data.map((item: ReturnType<typeof normalizeQuestionPayload>) => item.id);
  const existing = await prisma.question.findMany({ where: { id: { in: importedIds } } });
  const existingIds = new Set(existing.map((q) => q.id));
  const overwritten: string[] = data.filter((item: ReturnType<typeof normalizeQuestionPayload>) => existingIds.has(item.id)).map((item: ReturnType<typeof normalizeQuestionPayload>) => item.id);
  const inserted: string[] = data.filter((item: ReturnType<typeof normalizeQuestionPayload>) => !existingIds.has(item.id)).map((item: ReturnType<typeof normalizeQuestionPayload>) => item.id);

  const created: string[] = [];
  const updated: string[] = [];
  for (const item of data) {
    const existed = existingIds.has(item.id);
    await prisma.question.upsert({
      where: { id: item.id },
      update: {
        stem: item.stem,
        type: item.type,
        options: item.options,
        answer: item.answer,
        knowledgePoint: item.knowledgePoint,
        enabled: item.enabled,
        updatedAt: now,
      },
      create: item,
    });
    if (existed) updated.push(item.id);
    else created.push(item.id);
  }

  res.status(201).json({
    imported: data.length,
    total: data.length,
    inserted: created,
    overwritten: updated,
    insertedCount: created.length,
    overwrittenCount: updated.length,
    message: updated.length ? `导入完成，覆盖 ${updated.length} 条，新增 ${created.length} 条` : `导入完成，新增 ${created.length} 条`,
  });
});

adminRouter.delete('/questions/bulk', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((id: any) => String(id ?? '').trim()).filter(Boolean) : [];
  if (ids.length === 0) {
    return res.status(400).json({ message: 'ids is required' });
  }

  try {
    const existing = await prisma.question.findMany({ where: { id: { in: ids } }, select: { id: true } });
    const existingIds = existing.map((item) => item.id);
    if (existingIds.length === 0) {
      return res.status(404).json({ message: 'Question not found' });
    }

    const [answerDeleted, wrongDeleted, questionDeleted] = await prisma.$transaction([
      prisma.answerRecord.deleteMany({ where: { questionId: { in: existingIds } } }),
      prisma.wrongQuestion.deleteMany({ where: { questionId: { in: existingIds } } }),
      prisma.question.deleteMany({ where: { id: { in: existingIds } } }),
    ]);

    res.json({
      deletedCount: questionDeleted.count,
      requestedCount: ids.length,
      deletedIds: existingIds,
      missingIds: ids.filter((id: string) => !existingIds.includes(id)),
      relatedDeleted: {
        answerRecords: answerDeleted.count,
        wrongQuestions: wrongDeleted.count,
      },
    });
  } catch (error) {
    console.error('Bulk delete failed', error);
    return res.status(500).json({ message: 'Bulk delete failed' });
  }
});

adminRouter.get('/questions/export', async (_, res) => {
  const questions = await prisma.question.findMany({ orderBy: { createdAt: 'desc' } });
  res.json({ questions });
});
