import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chooseQuestions, grade, normalizeAnswer, scoreSession, verified } from '../server/engine.mjs';

const single = { id: 'single', type: '单选题', options: ['甲', '乙'], answer: 'B', courses: [1], verification: 'system' };
const multi = { id: 'multi', type: '多选题', options: ['甲', '乙', '丙'], answer: 'AC', courses: [1, 2], verification: 'system' };
const issue = { ...single, id: 'issue', verification: 'question_issue' };
const reasoned = { ...single, id: 'reasoned', verification: 'reasoned' };
const disabled = { ...single, id: 'disabled', enabled: false };
const fixture = [single, multi, issue, reasoned, disabled];

test('单选和多选判分、非法选项与歧义题', () => {
  assert.equal(grade(multi, 'CA'), true); assert.equal(grade(multi, 'A'), false);
  assert.equal(normalizeAnswer('CAAC', multi), 'AC');
  assert.throws(() => normalizeAnswer('AB', single));
  assert.throws(() => normalizeAnswer('Z', single));
  assert.throws(() => normalizeAnswer('', single));
  assert.equal(grade(issue, 'A'), null);
});
test('练习全部题、课程筛选、错题收藏筛选及停用题排除', () => {
  assert.equal(chooseQuestions(fixture, { mode: 'practice', count: 1 }).length, 4);
  assert.deepEqual(chooseQuestions(fixture, { mode: 'practice', course: 2 }), [multi.id]);
  const records = { single: { wrong: 1, mastered: false }, multi: { wrong: 1, mastered: true, favorite: true } };
  assert.deepEqual(chooseQuestions(fixture, { pool: 'wrong' }, records), [single.id]);
  assert.deepEqual(chooseQuestions(fixture, { pool: 'favorite' }, records), [multi.id]);
});
test('模拟测试排除未核验及歧义题；随机抽题不重复', () => {
  const ids = chooseQuestions(fixture, { mode: 'exam', count: 100 });
  assert.deepEqual(new Set(ids), new Set(['single', 'multi']));
  for (let i = 0; i < 20; i++) {
    const sample = chooseQuestions(fixture, { mode: 'practice', order: 'random' });
    assert.equal(sample.length, 4); assert.equal(new Set(sample).size, 4);
  }
});
test('模拟测试未答扣分，练习只计已答题', () => {
  const byId = new Map(fixture.map(q => [q.id, q]));
  const s = { mode: 'exam', ids: ['single', 'multi'], answers: { single: 'B' } };
  assert.equal(scoreSession(s, byId).score, 50);
  assert.equal(scoreSession({ ...s, mode: 'practice' }, byId).score, 100);
  assert.equal(scoreSession({ ...s, ids: ['issue'], answers: { issue: 'A' } }, byId).excluded, 1);
});
test('填空格式及明确同义答案兼容', () => {
  const q = { type: '填空题', answer: '2025', acceptedAnswers: ['二〇二五'], verification: 'system' };
  for (const value of ['2025', '２０２５', ' 二 〇 二 五 ', '“2025”。']) assert.equal(grade(q, value), true);
  for (const value of ['202', '2026', '', '   ']) assert.equal(grade(q, value), false);
  for (const value of [null, [], '   ', '《》', 'a'.repeat(501)]) assert.throws(() => normalizeAnswer(value, q));
});
test('发布题库题号唯一、选项答案有效、课程计数正确且逐题有解析', () => {
  const bank = JSON.parse(readFileSync(new URL('../data/bank.json', import.meta.url)));
  assert.ok(bank.questions.length >= 1362);
  assert.equal(new Set(bank.questions.map(q => q.id)).size, bank.questions.length);
  assert.equal(new Set(bank.questions.map(q => q.number)).size, bank.questions.length);
  assert.ok(bank.courses.length >= 2);
  const courses = new Set(bank.courses.map(c => c.number));
  for (const q of bank.questions) {
    assert.ok(q.note?.trim(), `${q.id} 缺少解析`);
    assert.ok(q.stem?.trim(), `${q.id} 缺少题干`);
    assert.ok(q.courses.length > 0 && q.courses.every(c => courses.has(c)), `${q.id} 课程无效`);
    assert.equal(normalizeAnswer(q.answer, q), q.answer, `${q.id} 答案无效`);
    assert.equal(grade(q, q.answer), q.verification === 'question_issue' ? null : true);
    for (const s of q.sources) assert.match(s.url, /^https?:\/\//);
  }
  for (const c of bank.courses) assert.equal(c.count, bank.questions.filter(q => q.enabled !== false && q.courses.includes(c.number)).length);
  const ids = chooseQuestions(bank.questions, { mode: 'exam', count: 100 });
  assert.equal(ids.length, 100); assert.equal(new Set(ids).size, 100);
  assert.ok(ids.every(id => verified(bank.questions.find(q => q.id === id))));
});
