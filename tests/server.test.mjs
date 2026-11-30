import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../server/app.mjs';

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'power-study-test-'));
  const bankPath = join(dir, 'bank.json');
  const bank = { version: 'test', courses: [{ number: 1, name: '电力交易', count: 20 }, { number: 2, name: '碳管理', count: 20 }], questions: Array.from({ length: 40 }, (_, i) => ({ id: `test-${i + 1}`, number: i + 1, type: '单选题', stem: `测试题 ${i + 1}`, options: ['正确选项', '错误选项'], answer: 'A', answerDisplay: 'A. 正确选项', courses: [i < 20 ? 1 : 2], note: '测试题的正确选项为 A，用于验证服务端判分。', sources: [], verification: 'system' })) };
  writeFileSync(bankPath, JSON.stringify(bank));
  return { dir, bankPath, bank };
}
async function start(t, options) {
  const app = createApp(options);
  const server = app.app.listen(0, '127.0.0.1'); await new Promise(r => server.once('listening', r));
  const url = `http://127.0.0.1:${server.address().port}/api`;
  let closed = false;
  const stop = async () => { if (!closed) { closed = true; await new Promise(resolve => server.close(() => { app.db.close(); resolve(); })); } };
  t.after(stop);
  function client() {
    const cookies = new Map();
    return { async call(path, data, method = 'POST', headers = {}) {
      const res = await fetch(url + path, { method: data === undefined ? 'GET' : method, headers: { Cookie: [...cookies.values()].join('; '), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }), ...headers }, body: data === undefined ? undefined : JSON.stringify(data) });
      const received = res.headers.getSetCookie();
      for (const raw of received) { const cookie = raw.split(';')[0]; cookies.set(cookie.split('=')[0], cookie); }
      return { status: res.status, body: await res.json(), cookies: received };
    } };
  }
  return { ...app, client, stop };
}

test('账号注册、跨设备合并、练习恢复、幂等判分、用户隔离、限时交卷与密码变更', async t => {
  const f = fixture(t);
  const { db, bank, client } = await start(t, { dbPath: ':memory:', bankPath: f.bankPath });
  const a = client(), b = client(), c = client();
  const initial = await a.call('/state');
  assert.equal(initial.body.user.username, null); assert.match(initial.cookies[0], /HttpOnly/); assert.match(initial.cookies[0], /SameSite=Lax/);
  const session = (await a.call('/sessions', { course: '1', count: 10 })).body;
  assert.equal(session.ids.length, 20);
  const q = bank.questions.find(q => q.id === session.ids[0]);
  const judged = await a.call(`/sessions/${session.id}/answer`, { questionId: q.id, answer: 'B' });
  assert.equal(judged.body.graded[q.id], false);
  await a.call(`/sessions/${session.id}/answer`, { questionId: q.id, answer: q.answer });
  assert.equal((await a.call('/state')).body.records[q.id].attempts, 1);
  await a.call(`/marks/${q.id}`, { favorite: true }, 'PATCH');
  const legacy = JSON.parse(db.prepare('SELECT payload FROM sessions WHERE id=?').get(session.id).payload);
  legacy.ids = legacy.ids.slice(0, 10); legacy.current = 5; legacy.options.count = 10; delete legacy.allQuestions;
  db.prepare('UPDATE sessions SET payload=? WHERE id=?').run(JSON.stringify(legacy), session.id);
  const restored = (await a.call('/state')).body.active.find(s => s.id === session.id);
  assert.equal(restored.ids.length, 20); assert.equal(restored.ids[restored.current], legacy.ids[5]);
  assert.deepEqual(restored.answers, legacy.answers); assert.deepEqual(restored.graded, legacy.graded);
  assert.equal(restored.options.count, undefined);
  assert.equal((await a.call('/auth/register', { username: '跨设备测试', password: 'test-password-123' })).status, 200);
  assert.equal((await b.call('/auth/login', { username: '跨设备测试', password: 'wrong-password' })).status, 401);
  assert.equal((await b.call('/auth/login', { username: '跨设备测试', password: 'test-password-123' })).status, 200);
  const synced = (await b.call('/state')).body;
  assert.equal(synced.records[q.id].favorite, true); assert.equal(synced.records[q.id].wrong, 1); assert.equal(synced.active[0].id, session.id);
  await b.call(`/sessions/${session.id}/position`, { current: 3 });
  assert.equal((await a.call(`/sessions/${session.id}`)).body.current, 3);
  assert.equal((await c.call(`/sessions/${session.id}`)).status, 404);
  const unknown = bank.questions.find(x => !session.ids.includes(x.id));
  assert.equal((await a.call(`/sessions/${session.id}/answer`, { questionId: unknown.id, answer: 'A' })).status, 400);
  assert.equal((await a.call('/sessions', { mode: 'exam', count: 10000 })).status, 400);
  assert.equal((await a.call('/auth/logout', {}, 'POST', { Origin: 'https://unrelated.example' })).status, 403);
  assert.equal((await a.call('/auth/logout', {}, 'POST', { 'Content-Type': 'text/plain' })).status, 415);
  const exam = (await a.call('/sessions', { mode: 'exam', count: 10, minutes: 1 })).body;
  const first = bank.questions.find(x => x.id === exam.ids[0]);
  await a.call(`/sessions/${exam.id}/answer`, { questionId: first.id, answer: 'A' });
  const cleared = await a.call(`/sessions/${exam.id}/answer`, { questionId: first.id, answer: '' });
  assert.equal(Object.keys(cleared.body.answers).length, 0);
  await a.call(`/sessions/${exam.id}/answer`, { questionId: first.id, answer: first.answer });
  const payload = JSON.parse(db.prepare('SELECT payload FROM sessions WHERE id=?').get(exam.id).payload); payload.deadline = Date.now() - 1;
  db.prepare('UPDATE sessions SET payload=? WHERE id=?').run(JSON.stringify(payload), exam.id);
  const finished = (await a.call(`/sessions/${exam.id}`)).body;
  assert.equal(finished.status, 'completed'); assert.equal(finished.result.score, 10);
  await a.call(`/sessions/${exam.id}/finish`, {});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM attempts WHERE session_id=?').get(exam.id).n, 10);
  const late = (await a.call(`/sessions/${exam.id}/answer`, { questionId: first.id, answer: 'B' })).body;
  assert.equal(late.answers[first.id], first.answer);
  await c.call(`/marks/${unknown.id}`, { favorite: true }, 'PATCH');
  await c.call('/auth/login', { username: '跨设备测试', password: 'test-password-123' });
  assert.equal((await a.call('/state')).body.records[unknown.id].favorite, true);
  assert.equal((await a.call('/auth/password', { currentPassword: 'test-password-123', password: 'replacement-password' })).status, 200);
  assert.equal((await b.call('/state')).body.user.username, null);
  const exported = (await a.call('/export')).body;
  assert.equal(exported.username, '跨设备测试'); assert.ok(!JSON.stringify(exported).includes('replacement-password'));
  assert.equal((await a.call('/auth/logout', {})).status, 200);
  assert.equal((await a.call('/state')).body.user.username, null);
  t.after(() => rmSync(f.dir, { recursive: true, force: true }));
});

test('管理权限隔离、导入预检与原子性、编辑停用、SQLite重启保持题库和账号', async t => {
  const f = fixture(t), dbPath = join(f.dir, 'study.sqlite');
  const config = { dbPath, bankPath: f.bankPath, adminUsername: 'test-admin', adminPassword: 'test-admin-password' };
  const first = await start(t, config), admin = first.client(), visitor = first.client();
  assert.equal((await visitor.call('/admin/bank')).status, 401);
  assert.deepEqual((await admin.call('/admin/state')).body, { authenticated: false, configured: true });
  assert.equal((await admin.call('/admin/login', { username: 'test-admin', password: 'incorrect' })).status, 401);
  const auth = await admin.call('/admin/login', { username: 'test-admin', password: 'test-admin-password' });
  assert.equal(auth.status, 200); assert.match(auth.cookies[0], /HttpOnly/); assert.match(auth.cookies[0], /Path=\/api\/admin/);
  const legacy = { id: 'new-1', stem: '新导入题', type: 'multiple', options: [{ id: 'A', text: '甲' }, { id: 'C', text: '乙' }], answer: ['A', 'C'], knowledgePoint: '碳核算', explanation: '甲与乙均满足本题条件，因此全部选择。' };
  const invalid = await admin.call('/admin/bank/validate', [legacy, { ...legacy }]);
  assert.equal(invalid.body.valid, false); assert.equal(invalid.body.errors.length, 1);
  assert.equal((await admin.call('/admin/bank/import', [legacy, { ...legacy, id: 'bad', answer: ['Z'] }])).status, 400);
  assert.equal((await admin.call('/admin/bank')).body.questions.length, 40);
  const beforeImport = (await visitor.call('/sessions', {})).body;
  const beforeVersion = (await visitor.call('/state')).body.bankVersion;
  assert.equal((await admin.call('/admin/bank/import', [legacy])).body.imported, 1);
  let bank = (await visitor.call('/bank')).body;
  const refreshed = (await visitor.call('/state')).body;
  assert.equal(refreshed.bankVersion, bank.version);
  assert.notEqual(refreshed.bankVersion, beforeVersion);
  assert.ok(refreshed.active.find(s => s.id === beforeImport.id).ids.includes(legacy.id));
  const inserted = bank.questions.find(q => q.id === legacy.id);
  assert.equal(inserted.answer, 'AB'); assert.equal(inserted.note, legacy.explanation);
  assert.equal(bank.courses.find(c => c.number === inserted.courses[0]).name, '碳核算');
  const originalVersion = bank.version;
  await admin.call('/admin/questions/test-1', { enabled: false }, 'PATCH');
  assert.equal((await visitor.call('/sessions', {})).body.ids.includes('test-1'), false);
  assert.equal((await visitor.call('/bank')).body.questions.find(q => q.id === 'test-1').enabled, false);
  assert.equal((await admin.call('/admin/questions/test-2', { id: 'renamed' }, 'PATCH')).status, 400);
  assert.equal((await visitor.call('/admin/questions/test-2', { note: '非法修改' }, 'PATCH')).status, 401);
  await visitor.call('/auth/register', { username: '重启测试', password: 'persist-password' });
  const q = first.bank.questions.find(q => q.id === 'test-2');
  await visitor.call(`/marks/${q.id}`, { favorite: true }, 'PATCH');
  bank = (await admin.call('/admin/bank/export')).body;
  assert.notEqual(bank.version, originalVersion); assert.equal(bank.questions.length, 41);
  assert.equal(first.db.prepare('PRAGMA integrity_check').get().integrity_check, 'ok');
  await first.stop();
  const second = await start(t, config), restored = second.client();
  assert.deepEqual((await restored.call('/bank')).body, bank);
  assert.equal((await restored.call('/auth/login', { username: '重启测试', password: 'persist-password' })).status, 200);
  assert.equal((await restored.call('/state')).body.records[q.id].favorite, true);
  assert.equal((await restored.call('/health')).body.questions, 40);
  t.after(() => rmSync(f.dir, { recursive: true, force: true }));
});
