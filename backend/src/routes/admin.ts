import { Router } from 'express';
import { Prisma } from '@prisma/client';
import { prisma } from '../lib/prisma.js';
import { adminAuthMiddleware } from '../lib/adminAuth.js';
import { writeAuditLog } from '../lib/audit.js';

export const adminRouter = Router();
adminRouter.use(adminAuthMiddleware);

type NormalizedQuestion = {
  id: string;
  stem: string;
  type: 'single' | 'multiple';
  options: { id: string; text: string }[];
  answer: string[];
  knowledgePoint: string | null;
  category: string | null;
  enabled: boolean;
};

function actor(req: any) {
  return req.adminUsername || 'admin';
}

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

function normalizeText(value: unknown) {
  const text = String(value ?? '').trim();
  return text || null;
}

function normalizeQuestionPayload(body: any): NormalizedQuestion {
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
  const knowledgePoint = normalizeText(body?.knowledgePoint);
  const category = normalizeText(body?.category);
  const enabled = body?.enabled !== false;

  return { id, stem, type, options, answer, knowledgePoint, category, enabled };
}

function parseImportItems(body: any) {
  if (Array.isArray(body)) return body;
  if (Array.isArray(body?.questions)) return body.questions;
  return [];
}

function validateQuestion(question: NormalizedQuestion, index: number, seenIds: Set<string>) {
  const errors: string[] = [];
  const optionIds = new Set(question.options.map((option) => option.id));

  if (!question.id) errors.push('???? ID');
  if (!question.stem) errors.push('????');
  if (question.options.length < 2) errors.push('???? 2 ???');
  if (question.answer.length === 0) errors.push('??????');
  if (question.answer.some((answer) => !optionIds.has(answer))) errors.push('???????? ID');
  if (question.type === 'single' && question.answer.length !== 1) errors.push('?????? 1 ???');
  if (question.id && seenIds.has(question.id)) errors.push('??????? ID ??');
  if (question.id) seenIds.add(question.id);

  return errors.map((message) => ({ index: index + 1, id: question.id || null, message }));
}

function validateImportItems(items: any[]) {
  const seenIds = new Set<string>();
  const normalized = items.map(normalizeQuestionPayload);
  const invalidIndexes = new Set<number>();
  const errors = normalized.flatMap((question, index) => {
    const itemErrors = validateQuestion(question, index, seenIds);
    if (itemErrors.length > 0) invalidIndexes.add(index);
    return itemErrors;
  });
  return {
    normalized,
    errors,
    total: items.length,
    valid: items.length - invalidIndexes.size,
    invalid: invalidIndexes.size,
  };
}

function buildQuestionWhere(req: any): Prisma.QuestionWhereInput {
  const keyword = String(req.query.keyword ?? '').trim();
  const type = String(req.query.type ?? '').trim();
  const knowledgePoint = String(req.query.knowledgePoint ?? '').trim();
  const category = String(req.query.category ?? '').trim();
  const enabledText = String(req.query.enabled ?? '').trim();
  const enabled = enabledText === 'true' ? true : enabledText === 'false' ? false : undefined;

  return {
    ...(type === 'single' || type === 'multiple' ? { type } : {}),
    ...(knowledgePoint ? { knowledgePoint } : {}),
    ...(category ? { category } : {}),
    ...(enabled !== undefined ? { enabled } : {}),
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
  };
}

adminRouter.get('/questions', async (req, res) => {
  const page = Math.max(1, Number(req.query.page ?? 1));
  const limit = Math.max(1, Math.min(100, Number(req.query.limit ?? 10)));
  const skip = (page - 1) * limit;
  const where = buildQuestionWhere(req);
  const [total, questions] = await Promise.all([
    prisma.question.count({ where }),
    prisma.question.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take: limit }),
  ]);
  res.json({ questions: serializeQuestions(questions), total, page, limit });
});

adminRouter.post('/questions/validate-import', async (req, res) => {
  const items = parseImportItems(req.body);
  const result = validateImportItems(items);
  const ids = result.normalized.map((item) => item.id).filter(Boolean);
  const existing = ids.length
    ? await prisma.question.findMany({ where: { id: { in: ids } }, select: { id: true } })
    : [];

  res.json({
    total: result.total,
    valid: result.valid,
    invalid: result.invalid,
    existingIds: existing.map((item) => item.id),
    errors: result.errors.slice(0, 50),
  });
});

adminRouter.post('/questions', async (req, res) => {
  const payload = normalizeQuestionPayload(req.body);
  const errors = validateQuestion(payload, 0, new Set()).map((item) => item.message);
  if (errors.length) return res.status(400).json({ message: 'Invalid question payload', errors });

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
        category: payload.category,
        enabled: payload.enabled,
        createdAt: now,
        updatedAt: now,
      },
    });

    await writeAuditLog({ actor: actor(req), action: 'create', entityType: 'question', entityId: question.id });
    res.status(201).json(serializeQuestion(question));
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      return res.status(409).json({ message: 'Question id already exists' });
    }
    throw error;
  }
});

adminRouter.post('/questions/import', async (req, res) => {
  const items = parseImportItems(req.body);
  const strategy = String(req.body?.strategy ?? req.query.strategy ?? 'upsert');
  if (!['upsert', 'skip', 'createOnly'].includes(strategy)) {
    return res.status(400).json({ message: 'Invalid import strategy' });
  }

  if (items.length === 0) {
    return res.status(400).json({ message: 'Import payload must be an array or { questions: [] }' });
  }

  const result = validateImportItems(items);
  if (result.errors.length) {
    return res.status(400).json({
      message: 'Import payload contains invalid questions',
      total: result.total,
      errors: result.errors.slice(0, 50),
    });
  }

  const now = BigInt(Date.now());
  const importedIds = result.normalized.map((item) => item.id);
  const existing = await prisma.question.findMany({ where: { id: { in: importedIds } }, select: { id: true } });
  const existingIds = new Set(existing.map((q) => q.id));

  if (strategy === 'createOnly' && existingIds.size > 0) {
    return res.status(409).json({
      message: 'Some question ids already exist',
      existingIds: Array.from(existingIds),
    });
  }

  const created: string[] = [];
  const updated: string[] = [];
  const skipped: string[] = [];

  for (const item of result.normalized) {
    const exists = existingIds.has(item.id);
    if (strategy === 'skip' && exists) {
      skipped.push(item.id);
      continue;
    }

    await prisma.question.upsert({
      where: { id: item.id },
      update: {
        stem: item.stem,
        type: item.type,
        options: item.options,
        answer: item.answer,
        knowledgePoint: item.knowledgePoint,
        category: item.category,
        enabled: item.enabled,
        updatedAt: now,
      },
      create: {
        id: item.id,
        stem: item.stem,
        type: item.type,
        options: item.options,
        answer: item.answer,
        knowledgePoint: item.knowledgePoint,
        category: item.category,
        enabled: item.enabled,
        createdAt: now,
        updatedAt: now,
      },
    });

    if (exists) updated.push(item.id);
    else created.push(item.id);
  }

  await writeAuditLog({
    actor: actor(req),
    action: 'import',
    entityType: 'question',
    detail: { strategy, createdCount: created.length, updatedCount: updated.length, skippedCount: skipped.length },
  });

  res.status(201).json({
    total: result.total,
    imported: created.length + updated.length,
    insertedCount: created.length,
    overwrittenCount: updated.length,
    skippedCount: skipped.length,
    inserted: created,
    overwritten: updated,
    skipped,
    message: `??????? ${created.length} ???? ${updated.length} ???? ${skipped.length} ?`,
  });
});

adminRouter.delete('/questions/bulk', async (req, res) => {
  const ids = Array.isArray(req.body?.ids) ? req.body.ids.map((id: any) => String(id ?? '').trim()).filter(Boolean) : [];
  if (ids.length === 0) {
    return res.status(400).json({ message: 'ids is required' });
  }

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

  await writeAuditLog({
    actor: actor(req),
    action: 'bulkDelete',
    entityType: 'question',
    detail: { ids: existingIds, answerRecords: answerDeleted.count, wrongQuestions: wrongDeleted.count },
  });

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
});

adminRouter.put('/questions/:id', async (req, res) => {
  const payload = normalizeQuestionPayload(req.body);
  const id = req.params.id;
  const errors = validateQuestion({ ...payload, id }, 0, new Set()).map((item) => item.message);
  if (errors.length) return res.status(400).json({ message: 'Invalid question payload', errors });

  const question = await prisma.question.update({
    where: { id },
    data: {
      stem: payload.stem,
      type: payload.type,
      options: payload.options,
      answer: payload.answer,
      knowledgePoint: payload.knowledgePoint,
      category: payload.category,
      enabled: payload.enabled,
      updatedAt: BigInt(Date.now()),
    },
  });

  await writeAuditLog({ actor: actor(req), action: 'update', entityType: 'question', entityId: id });
  res.json(serializeQuestion(question));
});

adminRouter.delete('/questions/:id', async (req, res) => {
  const id = req.params.id;
  const existed = await prisma.question.findUnique({ where: { id } });
  if (!existed) {
    return res.status(404).json({ message: 'Question not found' });
  }

  const [answerDeleted, wrongDeleted] = await prisma.$transaction([
    prisma.answerRecord.deleteMany({ where: { questionId: id } }),
    prisma.wrongQuestion.deleteMany({ where: { questionId: id } }),
    prisma.question.delete({ where: { id } }),
  ]);

  await writeAuditLog({
    actor: actor(req),
    action: 'delete',
    entityType: 'question',
    entityId: id,
    detail: { answerRecords: answerDeleted.count, wrongQuestions: wrongDeleted.count },
  });
  res.status(204).send();
});

adminRouter.patch('/questions/:id/toggle', async (req, res) => {
  const current = await prisma.question.findUnique({ where: { id: req.params.id } });
  if (!current) return res.status(404).json({ message: 'Question not found' });

  const question = await prisma.question.update({
    where: { id: req.params.id },
    data: { enabled: !current.enabled, updatedAt: BigInt(Date.now()) },
  });

  await writeAuditLog({
    actor: actor(req),
    action: question.enabled ? 'enable' : 'disable',
    entityType: 'question',
    entityId: question.id,
  });
  res.json(serializeQuestion(question));
});

adminRouter.get('/questions/export', async (_, res) => {
  const questions = await prisma.question.findMany({ orderBy: { createdAt: 'desc' } });
  res.json({ questions: serializeQuestions(questions) });
});
