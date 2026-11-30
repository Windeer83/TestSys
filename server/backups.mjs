import { mkdirSync, existsSync, readdirSync, unlinkSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';

export function scheduleBackups(db) {
  if (process.env.AUTO_BACKUP !== '1') return () => {};
  if (!process.env.DB_PATH) throw new Error('AUTO_BACKUP requires DB_PATH');
  const folder = resolve(dirname(process.env.DB_PATH), 'backups');
  mkdirSync(folder, { recursive: true });
  function snapshot() {
    try {
      const day = new Date().toISOString().slice(0, 10);
      const destination = resolve(folder, `study-${day}.sqlite`);
      if (!existsSync(destination)) {
        db.prepare('VACUUM INTO ?').run(destination);
        console.log(`Database snapshot created: study-${day}.sqlite`);
      }
      const snapshots = readdirSync(folder).filter(n => /^study-\d{4}-\d{2}-\d{2}\.sqlite$/.test(n)).sort().reverse();
      for (const name of snapshots.slice(7)) {
        const path = resolve(folder, name);
        if (dirname(path) === folder && statSync(path).isFile()) unlinkSync(path);
      }
    } catch (error) { console.error('Database snapshot failed:', error.message); }
  }
  snapshot();
  const timer = setInterval(snapshot, 60 * 60e3); timer.unref();
  return () => clearInterval(timer);
}
