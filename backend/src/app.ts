import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { apiRouter } from './routes/index.js';
import { prisma } from './lib/prisma.js';

function parseCorsOrigins(value?: string) {
  const raw = value?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  if (raw.includes('*')) return '*';
  return raw.length > 0 ? raw : true;
}

const app = express();

app.use(express.json({ limit: '2mb' }));

app.use((req, res, next) => {
  const startedAt = Date.now();
  res.on('finish', () => {
    const elapsed = Date.now() - startedAt;
    if (elapsed > 1000 || req.path.startsWith('/api')) {
      console.log(`[http] ${req.method} ${req.originalUrl} ${res.statusCode} ${elapsed}ms`);
    }
  });
  next();
});

app.use(
  cors({
    origin: parseCorsOrigins(process.env.CORS_ORIGIN),
    credentials: false,
  })
);

app.use('/api', apiRouter);

app.get('/api', (_, res) => {
  res.json({ ok: true, message: 'API is running' });
});

app.get('/health', (_, res) => {
  res.json({ ok: true });
});

app.get('/api/ready', async (_, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    const [questions, users] = await Promise.all([
      prisma.question.count(),
      prisma.anonymousUser.count(),
    ]);
    res.json({ ok: true, database: true, questions, users });
  } catch (error) {
    console.error('[ready] database check failed', error);
    res.status(503).json({ ok: false, database: false, message: 'Database is not ready' });
  }
});

const publicDir = path.resolve(process.cwd(), 'public');
const indexHtml = path.join(publicDir, 'index.html');

if (existsSync(indexHtml)) {
  app.use(express.static(publicDir));

  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(indexHtml);
    }

    return next();
  });
} else {
  console.warn(`[web] frontend dist not found: ${indexHtml}`);
}

app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[error]', err);
  if (res.headersSent) return;
  res.status(500).json({ message: 'Internal server error' });
});

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

app.listen(port, host, () => {
  console.log(`API + Web running on ${host}:${port}`);
  console.log(`[startup] dbInitMode=${process.env.DB_INIT_MODE || 'safe'} cors=${process.env.CORS_ORIGIN || '(default)'}`);
});
