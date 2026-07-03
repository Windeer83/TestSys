import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import path from 'node:path';
import { existsSync } from 'node:fs';
import { apiRouter } from './routes/index.js';

function parseCorsOrigins(value?: string) {
  const raw = value?.split(',').map((s) => s.trim()).filter(Boolean) ?? [];
  if (raw.includes('*')) return '*';
  return raw.length > 0 ? raw : true;
}

const app = express();

app.use(express.json({ limit: '2mb' }));

app.use(
  cors({
    origin: parseCorsOrigins(process.env.CORS_ORIGIN),
    credentials: false,
  })
);

// ================= API 路由 =================
app.use('/api', apiRouter);

app.get('/api', (_, res) => {
  res.json({ ok: true, message: 'API is running' });
});

app.get('/health', (_, res) => {
  res.json({ ok: true });
});

// ================= 前端静态资源托管 =================
// Docker 运行时，Dockerfile 会把 frontend/dist 复制到 /app/backend/public
const publicDir = path.resolve(process.cwd(), 'public');
const indexHtml = path.join(publicDir, 'index.html');

if (existsSync(indexHtml)) {
  app.use(express.static(publicDir));

  // React/Vite 前端路由兜底：
  // 不是 /api 开头的 GET 请求，都返回 index.html
  app.use((req, res, next) => {
    if (req.method === 'GET' && !req.path.startsWith('/api')) {
      return res.sendFile(indexHtml);
    }

    return next();
  });
} else {
  console.warn(`[web] frontend dist not found: ${indexHtml}`);
}

// ================= 启动服务 =================
const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '0.0.0.0';

app.listen(port, host, () => {
  console.log(`API + Web running on ${host}:${port}`);
});
