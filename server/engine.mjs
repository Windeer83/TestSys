import { randomInt } from 'node:crypto';

export const usable = q => Boolean(q?.answer) && q.verification !== 'question_issue';
export const verified = q => usable(q) && ['system', 'web_supported'].includes(q.verification);
export function normalizeFillAnswer(value) {
  let result = value.normalize('NFKC').replace(/\s+/gu, '').trim();
  result = result.replace(/[。]$/, '');
  for (const [left, right] of [['“', '”'], ['‘', '’'], ['"', '"'], ["'", "'"], ['《', '》']]) {
    if (result.startsWith(left) && result.endsWith(right)) result = result.slice(left.length, -right.length);
  }
  return result;
}
export function normalizeAnswer(value, question) {
  if (question.type === '填空题') {
    if (typeof value !== 'string' || value.length > 500 || !normalizeFillAnswer(value)) throw new Error('请填写答案，最多 500 个字符');
    return value.normalize('NFKC').trim();
  }
  if (typeof value !== 'string' || value.length > 12) throw new Error('请选择有效选项');
  const result = [...new Set(value.split(''))].sort().join('');
  if (!result || [...result].some(x => !/^[A-Z]$/.test(x) || x.charCodeAt(0) - 65 >= question.options.length)) throw new Error('请选择有效选项');
  if (question.type !== '多选题' && result.length !== 1) throw new Error('本题只能选择一个选项');
  return result;
}
export function grade(question, answer) {
  if (!usable(question)) return null;
  if (question.type === '填空题') {
    if (typeof answer !== 'string' || !normalizeFillAnswer(answer)) return false;
    return [question.answer, ...(question.acceptedAnswers || [])].some(value => normalizeFillAnswer(value) === normalizeFillAnswer(answer));
  }
  return [...answer].sort().join('') === [...question.answer].sort().join('');
}
export function chooseQuestions(bank, options, records = {}) {
  let pool = bank.filter(q => q.enabled !== false && (!options.course || q.courses.includes(Number(options.course))) &&
    (!options.type || q.type === options.type));
  if (options.mode === 'exam') pool = pool.filter(verified);
  if (options.pool === 'wrong') pool = pool.filter(q => records[q.id]?.wrong > 0 && !records[q.id]?.mastered);
  if (options.pool === 'favorite') pool = pool.filter(q => records[q.id]?.favorite);
  if (options.order === 'random' || options.mode === 'exam') {
    pool = [...pool];
    for (let i = pool.length - 1; i > 0; i--) { const j = randomInt(i + 1); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  }
  return (options.mode === 'exam' ? pool.slice(0, options.count) : pool).map(q => q.id);
}
export function scoreSession(session, byId) {
  let correct = 0, scored = 0, answered = 0, excluded = 0;
  const results = {};
  for (const id of session.ids) {
    const answer = session.answers[id] || '';
    if (!answer && session.mode === 'practice') continue;
    if (answer) answered++;
    const result = grade(byId.get(id), answer);
    results[id] = result;
    if (result === null) excluded++;
    else { scored++; if (result) correct++; }
  }
  return { correct, scored, answered, excluded, score: scored ? Math.round(correct / scored * 100) : null, results };
}
