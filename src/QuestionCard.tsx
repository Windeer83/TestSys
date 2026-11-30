import { Star, Check, X, AlertCircle, ExternalLink } from 'lucide-react';
import type { Bank, Question, Session } from './types';
import { verificationLabels } from './api';

export function Explanation({ question, result, selection }: { question: Question; result?: boolean | null; selection?: string }) {
  return <section className={`explanation ${question.verification === 'question_issue' ? 'caution' : result === false ? 'incorrect' : ''}`} aria-label="答案与依据">
    <div className="explanation-title">{question.verification === 'question_issue' ? <AlertCircle/> : result === false ? <X/> : <Check/>}<strong>{question.verification === 'question_issue' ? '本题仅供辨析，不计对错' : result === undefined ? '参考答案' : result ? '回答正确' : '再巩固一下'}</strong><span>{verificationLabels[question.verification]}</span></div>
    {selection !== undefined && <p>你的答案：<b>{selection || '未作答'}</b></p>}
    <p>参考答案：<b>{question.answerDisplay || '参见下方说明'}</b></p>
    {question.verification === 'reasoned' && <p className="caution-text">此答案依据题意推定，未取得系统答案，请结合教材复核。</p>}
    {question.note && <div className="explanation-body"><h3>题目解析</h3><p className="explanation-note">{question.note}</p></div>}
    {question.sources.length > 0 && <div className="sources">{question.sources.map((s, i) => /^https?:\/\//i.test(s.url) ? <a key={i} href={s.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={14}/>{s.title}</a> : <span key={i}>来源：{s.title}</span>)}</div>}
  </section>;
}
export function QuestionCard({ bank, question: q, session, selected, select, submit, move, next, favorite, toggleFavorite, busy, reviewOnly = false }: {
  bank: Bank; question: Question; session: Session; selected: string; select: (letter: string) => void; submit: () => void; move: (index: number) => void; next: () => void; favorite: boolean; toggleFavorite: () => void; busy: boolean; reviewOnly?: boolean;
}) {
  const finished = session.status !== 'active';
  const judged = session.mode === 'practice' && Object.hasOwn(session.graded, q.id);
  const show = reviewOnly || finished || judged;
  const result = finished ? session.result?.results[q.id] : session.graded[q.id];
  const answer = session.answers[q.id] || selected;
  return <article className="question-card panel">
    <div className="question-meta"><div><span className="type-label">{q.type}</span><span>第 {session.current + 1} / {session.ids.length} 题</span></div><button className={`text-button favorite ${favorite ? 'is-favorite' : ''}`} onClick={toggleFavorite} aria-pressed={favorite}><Star size={24} fill={favorite ? 'currentColor' : 'none'}/>{favorite ? '已收藏' : '收藏'}</button></div>
    <p className="course-name">{q.courses.map(c => bank.courses.find(x => x.number === c)?.name).join(' · ')}</p>
    <h2 className="question-stem">{q.stem}</h2>
    {q.verification === 'question_issue' && <p className="issue-note"><AlertCircle size={17}/> 此题存在歧义，提交后查看辨析，不计对错。</p>}
    {q.type === '多选题' && <p className="small muted question-hint">选择所有符合题意的选项，再提交答案。</p>}
    {q.type === '填空题' ? <div className="fill-answer"><label htmlFor={`fill-${q.id}`}>填写答案</label><input id={`fill-${q.id}`} aria-label="填空答案" value={show ? answer : selected} onChange={e => select(e.target.value)} maxLength={500} disabled={show || busy} autoComplete="off" placeholder="请输入空缺内容" onKeyDown={e => { if (e.key === 'Enter' && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}/><p className="small muted">按完整内容核对，兼容空格、全半角及已核实的同义写法。</p>{q.frequency && <p className="small muted">抽样 {q.frequency.rounds} 轮中出现 {q.frequency.count} 次 · 频次第 {q.frequency.rank} 名</p>}</div> : <div className="options" role="group" aria-label="答案选项">{q.options.map((option, i) => {
      const letter = String.fromCharCode(65 + i);
      const isSelected = (show ? answer : selected).includes(letter);
      const correct = show && q.verification !== 'question_issue' && q.answer?.includes(letter);
      const wrong = show && q.verification !== 'question_issue' && isSelected && !correct;
      return <button key={letter} className={`option ${isSelected ? 'selected' : ''} ${correct ? 'correct' : ''} ${wrong ? 'wrong' : ''}`} onClick={() => select(letter)} disabled={show || busy} aria-pressed={isSelected}><span className="option-letter">{letter}</span><span>{option}</span>{correct && <Check className="option-state" size={20}/>}</button>;
    })}</div>}
    {show && <Explanation question={q} result={result} selection={session.answers[q.id] || ''}/>}
    <div className="question-footer"><button disabled={session.current === 0 || busy} onClick={() => move(session.current - 1)}>上一题</button><span className="footer-hint">{show ? '答案与依据已展开' : session.mode === 'exam' && session.answers[q.id] === selected && selected ? '答案已保存' : q.type === '填空题' ? '填写后提交或点击下一题' : '选择后提交或点击下一题'}</span><div>{!show && <button className="primary" onClick={submit} disabled={!selected.trim() || busy}>{session.mode === 'exam' ? '保存答案' : '提交答案'}</button>}<button onClick={next} disabled={session.current === session.ids.length - 1 || busy}>{show && result === false && session.mode === 'practice' && !finished ? '继续下一题' : '下一题'}</button></div></div>
  </article>;
}
