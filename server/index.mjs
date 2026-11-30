import express from 'express';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { createApp } from './app.mjs';
import { scheduleBackups } from './backups.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const { app, db } = createApp();
const stopBackups = scheduleBackups(db);
let vite;
if (process.argv.includes('--dev')) {
  const { createServer } = await import('vite');
  vite = await createServer({ root, server: { middlewareMode: true }, appType: 'spa' });
  app.use(vite.middlewares);
} else {
  if (!existsSync(resolve(root, 'dist/index.html'))) throw new Error('请先运行 npm run build');
  app.use(express.static(resolve(root, 'dist'), { index: false }));
  app.get('/{*path}', (_req, res) => res.sendFile(resolve(root, 'dist/index.html')));
}
const port = Number(process.env.PORT || 4317);
const host = process.env.HOST || '0.0.0.0';
const server = app.listen(port, host, () => {
  console.log(`电力交易练习册: http://localhost:${port}`);
  if (host === '0.0.0.0') for (const entries of Object.values(networkInterfaces())) for (const net of entries || []) if (net.family === 'IPv4' && !net.internal) console.log(`局域网: http://${net.address}:${port}`);
});
server.on('error', error => { console.error(error.message); process.exitCode = 1; });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(async () => { stopBackups(); await vite?.close(); db.close(); process.exit(0); }));
