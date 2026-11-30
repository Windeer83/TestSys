import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const cookieName = 'power_admin_session';
const hash = value => createHash('sha256').update(value).digest('hex');
const same = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const fail = (status, message) => Object.assign(new Error(message), { status });

export function mountAdmin(app, { db, store, limitAuth, username, password }) {
  const configured = Boolean(username && password);
  db.exec('CREATE TABLE IF NOT EXISTS admin_auth(token TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  const cookieOptions = { httpOnly: true, sameSite: 'strict', secure: process.env.SECURE_COOKIES === '1', path: '/api/admin' };
  app.use('/api/admin', (req, _res, next) => {
    const token = req.headers.cookie?.split(';').map(x => x.trim()).find(x => x.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
    req.adminToken = token ? hash(token) : null;
    req.isAdmin = configured && Boolean(req.adminToken && db.prepare('SELECT 1 FROM admin_auth WHERE token=? AND expires>?').get(req.adminToken, Date.now()));
    next();
  });
  app.get('/api/admin/state', (req, res) => res.json({ authenticated: req.isAdmin, configured }));
  app.post('/api/admin/login', limitAuth, (req, res) => {
    if (!configured) throw fail(503, '请先配置 ADMIN_USERNAME 和 ADMIN_PASSWORD');
    if (typeof req.body?.username !== 'string' || typeof req.body?.password !== 'string' || req.body.username.length > 128 || req.body.password.length > 256) throw fail(400, '请输入管理员用户名和密码');
    if (!same(req.body.username, username) || !same(req.body.password, password)) throw fail(401, '管理员用户名或密码不正确');
    const token = randomBytes(32).toString('hex');
    db.prepare('DELETE FROM admin_auth WHERE expires<?').run(Date.now());
    if (req.adminToken) db.prepare('DELETE FROM admin_auth WHERE token=?').run(req.adminToken);
    db.prepare('INSERT INTO admin_auth VALUES(?,?)').run(hash(token), Date.now() + 8 * 60 * 60e3);
    res.cookie(cookieName, token, { ...cookieOptions, maxAge: 8 * 60 * 60e3 });
    res.json({ ok: true });
  });
  app.post('/api/admin/logout', (req, res) => {
    if (req.adminToken) db.prepare('DELETE FROM admin_auth WHERE token=?').run(req.adminToken);
    res.clearCookie(cookieName, cookieOptions); res.json({ ok: true });
  });
  app.use('/api/admin', (req, _res, next) => req.isAdmin ? next() : next(fail(401, '请先登录管理员账号')));
  app.get('/api/admin/bank', (_req, res) => res.json(store.bank));
  app.get('/api/admin/bank/export', (_req, res) => {
    res.attachment('power-study-bank.json').type('application/json').send(store.json);
  });
  app.post('/api/admin/bank/validate', (req, res) => {
    const { valid, total, errors } = store.prepare(req.body);
    res.json({ valid, total, errors });
  });
  app.post('/api/admin/bank/import', (req, res) => res.json(store.save(store.prepare(req.body))));
  app.patch('/api/admin/questions/:id', (req, res) => {
    const old = store.byId.get(req.params.id);
    if (!old) throw fail(404, '题目不存在');
    if (req.body?.id !== undefined && req.body.id !== old.id) throw fail(400, '不能修改已有题目的 ID');
    store.save(store.prepare([{ ...req.body, id: old.id }]));
    res.json(store.byId.get(old.id));
  });
  app.use('/api/admin', (_req, _res, next) => next(fail(404, '管理接口不存在')));
}
