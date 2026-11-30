import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';

const data = new URL('../data/', import.meta.url);
const bank = JSON.parse(readFileSync(new URL('bank.json', data), 'utf8'));
const audit = JSON.parse(readFileSync(new URL('bank-audit.json', data), 'utf8'));
const sourceDirectory = new URL('source/', data);
const sources = readdirSync(sourceDirectory).filter(name => name.endsWith('.json'));
const originals = sources.flatMap(name => JSON.parse(readFileSync(new URL(name, sourceDirectory), 'utf8')));

test('published bank preserves every supplied question and original answer exactly', () => {
  const byId = new Map(bank.questions.map(q => [q.id, q]));
  assert.equal(byId.size, originals.length);
  assert.equal(bank.questions.length, originals.length);
  for (const original of originals) {
    const q = byId.get(original.id);
    assert.ok(q, original.id);
    assert.equal(q.stem, original.stem, original.id);
    assert.deepEqual(q.options, original.options.map(option => option.text), original.id);
    assert.equal(q.answer, [...original.answer].sort().join(''), original.id);
    assert.ok(q.note.trim().length >= 12, `${original.id} needs a substantive explanation`);
    assert.ok(!/^(TODO|待补充|暂无解析)$/i.test(q.note.trim()), original.id);
    assert.ok(['system', 'web_supported', 'reasoned', 'question_issue'].includes(q.verification), original.id);
    assert.ok([...q.answer].every(letter => letter.charCodeAt(0) - 65 < q.options.length), original.id);
    if (q.answer.length > 1) assert.equal(q.type, '多选题', original.id);
    if (q.type === '判断题') assert.equal(q.options.length, 2, original.id);
  }
});

test('course counts and audit match the packaged bank and source bytes', () => {
  assert.equal(audit.total, bank.questions.length);
  assert.equal(audit.explained, bank.questions.length);
  assert.deepEqual(audit.missingExplanations, []);
  assert.equal(audit.version, bank.version);
  for (const course of bank.courses) {
    assert.equal(course.count, bank.questions.filter(q => q.courses.includes(course.number)).length, course.name);
  }
  assert.deepEqual(audit.questionIssues, bank.questions.filter(q => q.verification === 'question_issue').map(q => q.id));
  for (const source of audit.sources) {
    const bytes = readFileSync(new URL(source.file, sourceDirectory));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), source.sha256, source.file);
  }
});
