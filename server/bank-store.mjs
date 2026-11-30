import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';

const fail = message => Object.assign(new Error(message), { status: 400 });
const types = { single: '单选题', multiple: '多选题', judgment: '判断题', boolean: '判断题', fill: '填空题' };
const verifications = new Set(['system', 'web_supported', 'reasoned', 'question_issue']);

// Shipped questions stay in the image. Only administrator edits live on the data volume.
export function createBankStore(db, path) {
  const original = JSON.parse(readFileSync(path, 'utf8'));
  if (!Array.isArray(original.questions) || !Array.isArray(original.courses)) throw new Error('题库格式无效');
  db.exec(`CREATE TABLE IF NOT EXISTS question_overrides(id TEXT PRIMARY KEY, payload TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS custom_courses(number INTEGER PRIMARY KEY, name TEXT NOT NULL);`);
  const bank = { ...original, courses: [], questions: [] };
  const byId = new Map();
  let json, gzip;
  function refresh() {
    byId.clear();
    for (const q of original.questions) byId.set(q.id, q);
    for (const row of db.prepare('SELECT payload FROM question_overrides ORDER BY updated,id').all()) {
      const q = JSON.parse(row.payload); byId.set(q.id, q);
    }
    bank.questions = [...byId.values()].sort((a, b) => a.number - b.number || a.id.localeCompare(b.id));
    const courses = new Map(original.courses.map(c => [c.number, { ...c }]));
    for (const c of db.prepare('SELECT number,name FROM custom_courses ORDER BY number').all()) courses.set(c.number, { ...c });
    bank.courses = [...courses.values()].sort((a, b) => a.number - b.number).map(c => ({ ...c, count: bank.questions.filter(q => q.enabled !== false && q.courses.includes(c.number)).length }));
    bank.version = createHash('sha256').update(JSON.stringify([original.version, bank.courses, bank.questions])).digest('hex').slice(0, 20);
    json = JSON.stringify(bank); gzip = gzipSync(json);
  }
  refresh();
  function prepare(input) {
    const items = Array.isArray(input) ? input : input?.questions;
    if (!Array.isArray(items) || !items.length || items.length > 20000) throw fail('请提供包含 1–20000 道题目的 JSON 数组或 questions 数组');
    const courses = new Map(bank.courses.map(c => [c.number, { number: c.number, name: c.name }]));
    if (Array.isArray(input?.courses)) for (const c of input.courses) {
      if (!Number.isInteger(c.number) || c.number < 1 || typeof c.name !== 'string' || !c.name.trim() || c.name.length > 150) throw fail('课程编号或名称无效');
      courses.set(c.number, { number: c.number, name: c.name.trim() });
    }
    let nextNumber = Math.max(0, ...bank.questions.map(q => q.number)) + 1;
    const ids = new Set();
    const errors = [];
    const questions = [];
    items.forEach((raw, index) => {
      try {
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw fail('题目必须是对象');
        const id = String(raw.id || '').trim();
        if (!id || id.length > 100 || /[\s/\\]/u.test(id)) throw fail('题目 ID 不能为空，不能包含空格或斜线');
        if (ids.has(id)) throw fail('导入文件内题目 ID 重复');
        ids.add(id);
        const old = byId.get(id);
        const value = { ...old, ...raw };
        const stem = typeof value.stem === 'string' ? value.stem.trim() : '';
        if (!stem || stem.length > 10000) throw fail('题干不能为空且不能超过 10000 字符');
        const type = types[value.type] || value.type;
        if (!['单选题', '多选题', '判断题', '填空题'].includes(type)) throw fail('题型无效');
        if (!Array.isArray(value.options)) throw fail('options 必须为数组');
        const optionIds = value.options.map((o, i) => typeof o === 'string' ? String.fromCharCode(65 + i) : o?.id);
        if (new Set(optionIds).size !== optionIds.length) throw fail('选项 ID 重复');
        const options = value.options.map(o => typeof o === 'string' ? o.trim() : typeof o?.text === 'string' ? o.text.trim() : '');
        if (type !== '填空题' && (options.length < 2 || options.length > 12 || options.some(o => !o || o.length > 6000))) throw fail('选择题需包含 2–12 个非空选项');
        const sourceAnswer = Array.isArray(value.answer) ? value.answer : typeof value.answer === 'string' ? (type === '填空题' ? [value.answer] : value.answer.split('')) : [];
        const answer = type === '填空题' ? sourceAnswer.join('').trim() : [...new Set(sourceAnswer.map(a => {
          const i = optionIds.indexOf(a); if (i < 0) throw fail('答案必须对应有效选项'); return String.fromCharCode(65 + i);
        }))].sort().join('');
        if (!answer || answer.length > 500 || (type !== '多选题' && type !== '填空题' && answer.length !== 1)) throw fail('正确答案无效');
        const note = typeof raw.explanation === 'string' && raw.note === undefined ? raw.explanation.trim() : typeof value.note === 'string' ? value.note.trim() : '';
        if (!note || note.length > 20000) throw fail('请填写题目解析，最多 20000 字符');
        let assigned = value.courses;
        if (!Array.isArray(assigned) || !assigned.length) {
          const name = String(value.category || value.knowledgePoint || '导入题库').trim().slice(0, 150);
          let course = [...courses.values()].find(c => c.name === name);
          if (!course) { course = { number: Math.max(0, ...courses.keys()) + 1, name }; courses.set(course.number, course); }
          assigned = [course.number];
        }
        if (assigned.some(n => !Number.isInteger(n) || !courses.has(n))) throw fail('课程编号无效');
        const verification = value.verification || 'system';
        if (!verifications.has(verification)) throw fail('答案核验状态无效');
        const sources = value.sources || [];
        if (!Array.isArray(sources) || sources.length > 20 || sources.some(s => typeof s?.title !== 'string' || typeof s.url !== 'string' || !/^https?:\/\//.test(s.url))) throw fail('来源链接需使用 HTTP 或 HTTPS');
        if (value.enabled !== undefined && typeof value.enabled !== 'boolean') throw fail('enabled 必须为布尔值');
        const answerDisplay = type === '填空题' ? answer : [...answer].map(a => `${a}. ${options[a.charCodeAt(0) - 65]}`).join('；');
        questions.push({ ...value, id, number: old?.number ?? nextNumber++, type, stem, options: type === '填空题' ? [] : options, courses: [...new Set(assigned)], answer, answerDisplay, verification, note, sources, enabled: value.enabled !== false });
      } catch (error) { errors.push({ index: index + 1, id: raw?.id || null, message: error.message }); }
    });
    return { questions, courses: [...courses.values()], errors, total: items.length, valid: errors.length === 0 };
  }
  function save(prepared) {
    if (!prepared.valid) throw fail(prepared.errors.map(e => `第 ${e.index} 题：${e.message}`).slice(0, 10).join('；'));
    db.exec('BEGIN IMMEDIATE');
    try {
      const write = db.prepare('INSERT INTO question_overrides VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload,updated=excluded.updated');
      for (const q of prepared.questions) write.run(q.id, JSON.stringify(q), Date.now());
      const course = db.prepare('INSERT INTO custom_courses VALUES(?,?) ON CONFLICT(number) DO UPDATE SET name=excluded.name');
      for (const c of prepared.courses) course.run(c.number, c.name);
      db.exec('COMMIT');
    } catch (error) { db.exec('ROLLBACK'); throw error; }
    refresh();
    return { ok: true, imported: prepared.questions.length, total: bank.questions.length, version: bank.version };
  }
  return { bank, byId, prepare, save, get json() { return json; }, get gzip() { return gzip; } };
}
