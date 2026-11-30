import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import { randomBytes, randomUUID, createHash, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chooseQuestions, grade, normalizeAnswer, scoreSession } from './engine.mjs';
import { createBankStore } from './bank-store.mjs';
import { mountAdmin } from './admin.mjs';

const scryptAsync = promisify(scrypt);
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const hash = token => createHash('sha256').update(token).digest('hex');
const cookieName = 'power_study_session';
const fail = (status, message) => Object.assign(new Error(message), { status });
async function passwordHash(password, salt = randomBytes(16).toString('hex')) {
  const value = await scryptAsync(password, salt, 64, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 });
  return `${salt}:${value.toString('hex')}`;
}
async function passwordMatches(password, stored) {
  const actual = await passwordHash(password, stored.split(':')[0]);
  return timingSafeEqual(Buffer.from(actual), Buffer.from(stored));
}

export function createApp({ dbPath = process.env.DB_PATH || resolve(root, 'runtime/study.sqlite'), bankPath = resolve(root, 'data/bank.json'), adminUsername = process.env.ADMIN_USERNAME, adminPassword = process.env.ADMIN_PASSWORD } = {}) {
  if (dbPath !== ':memory:') mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;
    CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT UNIQUE COLLATE NOCASE, password TEXT, created INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS auth(token TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id), mode TEXT NOT NULL, status TEXT NOT NULL, created INTEGER NOT NULL, updated INTEGER NOT NULL, payload TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id, updated);
    CREATE TABLE IF NOT EXISTS attempts(session_id TEXT NOT NULL REFERENCES sessions(id), question_id TEXT NOT NULL, user_id TEXT NOT NULL REFERENCES users(id), answer TEXT NOT NULL, correct INTEGER, at INTEGER NOT NULL, PRIMARY KEY(session_id, question_id));
    CREATE INDEX IF NOT EXISTS attempts_user ON attempts(user_id);
    CREATE TABLE IF NOT EXISTS marks(user_id TEXT NOT NULL REFERENCES users(id), question_id TEXT NOT NULL, favorite INTEGER NOT NULL DEFAULT 0, mastered INTEGER NOT NULL DEFAULT 0, updated INTEGER NOT NULL, PRIMARY KEY(user_id, question_id));`);
  const store = createBankStore(db, bankPath);
  const { bank, byId } = store;
  const app = express();
  app.disable('x-powered-by');
  if (process.env.TRUST_PROXY_HOPS) {
    const hops = Number(process.env.TRUST_PROXY_HOPS);
    if (!Number.isInteger(hops) || hops < 1 || hops > 3) throw new Error('TRUST_PROXY_HOPS must be 1–3');
    app.set('trust proxy', hops);
  }
  app.use((req, res, next) => {
    res.set('X-Content-Type-Options', 'nosniff');
    res.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.set('X-Frame-Options', 'DENY');
    if (req.path.startsWith('/api/')) res.set('Cache-Control', 'no-store');
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      if (origin) {
        try { if (new URL(origin).host !== req.get('host')) return next(fail(403, '请求来源无效')); }
        catch { return next(fail(403, '请求来源无效')); }
      }
      if (!req.is('application/json')) return next(fail(415, '请求必须使用 JSON 格式'));
    }
    next();
  });
  app.use('/api/admin', express.json({ limit: '16mb' }));
  app.use(express.json({ limit: '128kb' }));
  const query = (sql, ...args) => db.prepare(sql).all(...args);
  const one = (sql, ...args) => db.prepare(sql).get(...args);
  const run = (sql, ...args) => db.prepare(sql).run(...args);
  const transact = fn => { db.exec('BEGIN IMMEDIATE'); try { const result = fn(); db.exec('COMMIT'); return result; } catch (e) { db.exec('ROLLBACK'); throw e; } };
  function signIn(res, id) {
    const token = randomBytes(32).toString('hex');
    run('INSERT INTO auth VALUES(?,?,?)', hash(token), id, Date.now() + 30 * 864e5);
    res.cookie(cookieName, token, { httpOnly: true, sameSite: 'lax', secure: process.env.SECURE_COOKIES === '1', maxAge: 30 * 864e5, path: '/' });
  }
  const limits = new Map();
  function limitAuth(req, _res, next) {
    const identity = typeof req.body?.username === 'string' ? req.body.username.trim().toLowerCase().slice(0, 24) : req.user?.username || 'anonymous';
    const now = Date.now();
    if (limits.size > 1000) for (const [k, v] of limits) if (v.until < now) limits.delete(k);
    for (const [key, max] of [[`ip:${req.ip}`, 240], [`account:${req.ip}:${identity}`, 30]]) {
      const item = limits.get(key);
      if (!item || item.until < now) limits.set(key, { count: 1, until: now + 15 * 60e3 });
      else if (++item.count > max) return next(fail(429, '操作过于频繁，请 15 分钟后重试'));
    }
    next();
  }
  app.get(['/health', '/api/health', '/api/ready'], (_req, res) => {
    db.prepare('SELECT 1').get();
    res.json({ ok: true, questions: bank.questions.filter(q => q.enabled !== false).length, explanations: bank.questions.filter(q => q.enabled !== false && q.note?.trim()).length, version: bank.version });
  });
  app.get('/api/bank', (req, res) => {
    res.set('Cache-Control', 'public, max-age=0, must-revalidate').type('application/json').vary('Accept-Encoding');
    if (/\bgzip\b/.test(req.get('accept-encoding') || '')) res.set('Content-Encoding', 'gzip').send(store.gzip);
    else res.send(store.json);
  });
  mountAdmin(app, { db, store, limitAuth, username: adminUsername, password: adminPassword });
  app.use('/api', (req, res, next) => {
    const token = req.headers.cookie?.split(';').map(s => s.trim()).find(s => s.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    req.tokenHash = token ? hash(token) : null;
    const session = req.tokenHash && one('SELECT * FROM auth WHERE token=? AND expires>?', req.tokenHash, Date.now());
    req.user = session ? one('SELECT * FROM users WHERE id=?', session.user_id) : null;
    if (!req.user) {
      const id = randomUUID();
      run('INSERT INTO users VALUES(?,NULL,NULL,?)', id, Date.now());
      req.user = one('SELECT * FROM users WHERE id=?', id);
      signIn(res, id);
    }
    next();
  });
  function records(userId) {
    const result = {};
    for (const r of query('SELECT question_id, COUNT(*) attempts, SUM(correct=1) correct, SUM(correct=0) wrong, MAX(at) lastAt FROM attempts WHERE user_id=? GROUP BY question_id', userId)) {
      result[r.question_id] = { attempts: r.attempts, correct: r.correct || 0, wrong: r.wrong || 0, lastAt: r.lastAt, favorite: false, mastered: false };
    }
    for (const m of query('SELECT * FROM marks WHERE user_id=?', userId)) result[m.question_id] = { attempts: 0, correct: 0, wrong: 0, ...result[m.question_id], favorite: Boolean(m.favorite), mastered: Boolean(m.mastered) };
    return result;
  }
  function loadSession(id, userId) {
    const row = one('SELECT payload FROM sessions WHERE id=? AND user_id=?', id, userId);
    if (!row) throw fail(404, '练习不存在或不属于当前账号');
    return expandPractice(JSON.parse(row.payload), userId);
  }
  function saveSession(session, userId) {
    session.updated = Date.now();
    run('UPDATE sessions SET status=?,updated=?,payload=? WHERE id=? AND user_id=?', session.status, session.updated, JSON.stringify(session), session.id, userId);
  }
  function expandPractice(session, userId) {
    if (session.mode !== 'practice' || session.status !== 'active' || (session.allQuestions && session.bankVersion === bank.version)) return session;
    const currentId = session.ids[session.current];
    const additional = chooseQuestions(bank.questions, { ...session.options, mode: 'practice' }, records(userId));
    // Retain answered questions even if a wrong/favorite filter no longer matches.
    session.ids = [...new Set([...session.ids, ...additional])];
    if (session.options.order !== 'random') session.ids.sort((a, b) => byId.get(a).number - byId.get(b).number);
    session.current = Math.max(0, session.ids.indexOf(currentId));
    session.allQuestions = true;
    session.bankVersion = bank.version;
    delete session.options.count;
    saveSession(session, userId);
    return session;
  }
  function addAttempt(session, userId, qid, answer, correct) {
    const inserted = run('INSERT OR IGNORE INTO attempts VALUES(?,?,?,?,?,?)', session.id, qid, userId, answer, correct === null ? null : Number(correct), Date.now());
    if (inserted.changes && correct !== null) run('INSERT INTO marks(user_id,question_id,mastered,updated) VALUES(?,?,?,?) ON CONFLICT(user_id,question_id) DO UPDATE SET mastered=excluded.mastered,updated=excluded.updated', userId, qid, Number(correct), Date.now());
  }
  function finish(session, userId) {
    if (session.status !== 'active') return session;
    session.status = 'completed'; session.completed = Date.now();
    session.result = scoreSession(session, byId);
    transact(() => {
      if (session.mode === 'exam') for (const qid of session.ids) addAttempt(session, userId, qid, session.answers[qid] || '', session.result.results[qid]);
      saveSession(session, userId);
    });
    return session;
  }
  function expire(session, userId) {
    if (session.mode === 'exam' && session.status === 'active' && session.deadline <= Date.now()) finish(session, userId);
    return session;
  }
  function mergeGuest(guest, target) {
    if (guest.username || guest.id === target.id) return;
    transact(() => {
      run('UPDATE sessions SET user_id=? WHERE user_id=?', target.id, guest.id);
      run('UPDATE attempts SET user_id=? WHERE user_id=?', target.id, guest.id);
      for (const m of query('SELECT * FROM marks WHERE user_id=?', guest.id)) run('INSERT INTO marks VALUES(?,?,?,?,?) ON CONFLICT(user_id,question_id) DO UPDATE SET favorite=MAX(marks.favorite,excluded.favorite),mastered=CASE WHEN excluded.updated>marks.updated THEN excluded.mastered ELSE marks.mastered END,updated=MAX(marks.updated,excluded.updated)', target.id, m.question_id, m.favorite, m.mastered, m.updated);
      run('DELETE FROM marks WHERE user_id=?', guest.id); run('DELETE FROM auth WHERE user_id=?', guest.id); run('DELETE FROM users WHERE id=?', guest.id);
    });
  }
  app.post('/api/auth/register', limitAuth, async (req, res) => {
    if (req.user.username) throw fail(400, '请先退出当前账号');
    const { username, password } = req.body;
    if (typeof username !== 'string' || !/^[\p{L}\p{N}_-]{2,24}$/u.test(username)) throw fail(400, '用户名需为 2–24 位文字、数字、下划线或短横线');
    if (typeof password !== 'string' || password.length < 8 || password.length > 128) throw fail(400, '密码长度需为 8–128 位');
    if (one('SELECT id FROM users WHERE username=?', username)) throw fail(409, '此用户名已被使用');
    const encoded = await passwordHash(password);
    try { run('UPDATE users SET username=?,password=? WHERE id=?', username, encoded, req.user.id); }
    catch (e) { if (String(e.message).includes('UNIQUE')) throw fail(409, '此用户名已被使用'); throw e; }
    run('DELETE FROM auth WHERE user_id=?', req.user.id); signIn(res, req.user.id);
    res.json({ ok: true });
  });
  app.post('/api/auth/login', limitAuth, async (req, res) => {
    const { username, password } = req.body;
    if (typeof username !== 'string' || typeof password !== 'string' || password.length > 128) throw fail(400, '请输入用户名和密码');
    const user = one('SELECT * FROM users WHERE username=?', username);
    const fallback = `0123456789abcdef0123456789abcdef:${'0'.repeat(128)}`;
    const matched = await passwordMatches(password, user?.password || fallback);
    if (!user || !matched) throw fail(401, '用户名或密码不正确');
    mergeGuest(req.user, user);
    if (req.tokenHash) run('DELETE FROM auth WHERE token=?', req.tokenHash);
    signIn(res, user.id); res.json({ ok: true });
  });
  app.post('/api/auth/logout', (req, res) => {
    if (req.tokenHash) run('DELETE FROM auth WHERE token=?', req.tokenHash);
    res.clearCookie(cookieName, { path: '/' }); res.json({ ok: true });
  });
  app.post('/api/auth/password', limitAuth, async (req, res) => {
    if (!req.user.username) throw fail(401, '请先登录');
    const { currentPassword, password } = req.body;
    if (typeof currentPassword !== 'string' || currentPassword.length > 128 || typeof password !== 'string' || password.length < 8 || password.length > 128) throw fail(400, '新密码需为 8–128 位');
    if (!await passwordMatches(currentPassword, req.user.password)) throw fail(401, '原密码不正确');
    run('UPDATE users SET password=? WHERE id=?', await passwordHash(password), req.user.id);
    run('DELETE FROM auth WHERE user_id=?', req.user.id); signIn(res, req.user.id); res.json({ ok: true });
  });
  app.get('/api/state', (req, res) => {
    const active = query("SELECT payload FROM sessions WHERE user_id=? AND status='active' ORDER BY updated DESC", req.user.id).map(r => expire(expandPractice(JSON.parse(r.payload), req.user.id), req.user.id)).filter(s => s.status === 'active');
    const history = query("SELECT payload FROM sessions WHERE user_id=? AND status<>'active' ORDER BY updated DESC LIMIT 100", req.user.id).map(r => { const s = JSON.parse(r.payload); return { id: s.id, mode: s.mode, count: s.ids.length, result: s.result, created: s.created, status: s.status, completed: s.completed }; });
    res.json({ bankVersion: bank.version, user: { id: req.user.id, username: req.user.username }, records: records(req.user.id), active, history });
  });
  app.post('/api/sessions', (req, res) => {
    const { mode = 'practice', course = '', type = '', order = 'sequence', pool = 'all', count = 20, minutes = 20 } = req.body;
    if (!['practice', 'exam'].includes(mode) || !['sequence', 'random'].includes(order) || !['all', 'wrong', 'favorite'].includes(pool) || !['', '单选题', '多选题', '判断题', '填空题'].includes(type) || (mode === 'exam' && (!Number.isInteger(count) || count < 1 || count > 100)) || !Number.isInteger(minutes) || minutes < 1 || minutes > 180 || (course && !bank.courses.some(c => c.number === Number(course)))) throw fail(400, '练习设置无效');
    const options = { mode, course, type, order, pool, minutes, ...(mode === 'exam' ? { count } : {}) };
    const ids = chooseQuestions(bank.questions, options, records(req.user.id));
    if (!ids.length) throw fail(400, mode === 'exam' ? '当前筛选下没有可计分题目，请调整设置' : '当前筛选下没有题目，请调整设置');
    const now = Date.now();
    const session = { id: randomUUID(), mode, options, ids, allQuestions: mode === 'practice', bankVersion: bank.version, answers: {}, graded: {}, current: 0, status: 'active', created: now, updated: now, deadline: mode === 'exam' ? now + minutes * 60e3 : null };
    const previous = query('SELECT payload FROM sessions WHERE user_id=? AND mode=? AND status=?', req.user.id, mode, 'active').map(row => expire(JSON.parse(row.payload), req.user.id));
    transact(() => {
      for (const old of previous) {
        if (old.status === 'active') { old.status = 'archived'; old.result = scoreSession(old, byId); saveSession(old, req.user.id); }
      }
      run('INSERT INTO sessions VALUES(?,?,?,?,?,?,?)', session.id, req.user.id, mode, 'active', now, now, JSON.stringify(session));
    });
    res.json(session);
  });
  app.get('/api/sessions/:id', (req, res) => res.json(expire(loadSession(req.params.id, req.user.id), req.user.id)));
  app.post('/api/sessions/:id/answer', (req, res) => {
    const session = expire(loadSession(req.params.id, req.user.id), req.user.id);
    if (session.status !== 'active') return res.json(session);
    const { questionId, answer } = req.body;
    if (!session.ids.includes(questionId)) throw fail(400, '此题不属于本轮练习');
    let value; try { value = session.mode === 'exam' && answer === '' ? '' : normalizeAnswer(answer, byId.get(questionId)); } catch (e) { throw fail(400, e.message); }
    if (session.mode === 'practice' && Object.hasOwn(session.graded, questionId)) return res.json(session);
    transact(() => {
      if (value) session.answers[questionId] = value;
      else delete session.answers[questionId];
      if (session.mode === 'practice') {
        session.graded[questionId] = grade(byId.get(questionId), value);
        addAttempt(session, req.user.id, questionId, value, session.graded[questionId]);
      }
      saveSession(session, req.user.id);
    });
    res.json(session);
  });
  app.post('/api/sessions/:id/position', (req, res) => {
    const session = expire(loadSession(req.params.id, req.user.id), req.user.id);
    if (!Number.isInteger(req.body.current) || req.body.current < 0 || req.body.current >= session.ids.length) throw fail(400, '题号无效');
    session.current = req.body.current; saveSession(session, req.user.id); res.json(session);
  });
  app.post('/api/sessions/:id/finish', (req, res) => res.json(finish(loadSession(req.params.id, req.user.id), req.user.id)));
  app.patch('/api/marks/:id', (req, res) => {
    if (!byId.has(req.params.id)) throw fail(404, '题目不存在');
    const old = one('SELECT * FROM marks WHERE user_id=? AND question_id=?', req.user.id, req.params.id);
    const { favorite, mastered } = req.body;
    if ((favorite !== undefined && typeof favorite !== 'boolean') || (mastered !== undefined && typeof mastered !== 'boolean')) throw fail(400, '标记无效');
    run('INSERT INTO marks VALUES(?,?,?,?,?) ON CONFLICT(user_id,question_id) DO UPDATE SET favorite=excluded.favorite,mastered=excluded.mastered,updated=excluded.updated', req.user.id, req.params.id, favorite === undefined ? old?.favorite || 0 : Number(favorite), mastered === undefined ? old?.mastered || 0 : Number(mastered), Date.now());
    res.json({ ok: true });
  });
  app.get('/api/export', (req, res) => res.json({ version: 1, exportedAt: new Date().toISOString(), username: req.user.username, bankVersion: bank.version, records: records(req.user.id), sessions: query('SELECT payload FROM sessions WHERE user_id=? ORDER BY created', req.user.id).map(x => JSON.parse(x.payload)) }));
  app.use('/api', (_req, _res, next) => next(fail(404, '接口不存在')));
  app.use((err, _req, res, _next) => {
    const status = err.status || 500;
    if (status >= 500) console.error(err);
    res.status(status).json({ error: status >= 500 ? '服务暂时出错，请重试' : err.message });
  });
  return { app, db, bank };
}
