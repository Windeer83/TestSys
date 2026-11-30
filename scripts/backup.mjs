import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const source = process.env.DB_PATH || resolve(root, 'runtime/study.sqlite');
const folder = resolve(dirname(source), 'backups');
mkdirSync(folder, { recursive: true });
const target = resolve(folder, `manual-${new Date().toISOString().replace(/[:.]/g, '-')}.sqlite`);
const db = new DatabaseSync(source, { readOnly: true });
try {
  db.exec('PRAGMA busy_timeout=10000');
  db.prepare('VACUUM INTO ?').run(target);
  console.log(target);
} finally { db.close(); }
