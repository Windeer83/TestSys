import { useState, useMemo, useDeferredValue } from 'react';
import { Search, Star, Check, ChevronDown } from 'lucide-react';
import type { Bank, State, View } from './types';
import { Explanation } from './QuestionCard';
import { verificationLabels } from './api';

export function Library({ bank, state, view, mark, practice }: { bank: Bank; state: State; view: View; mark: (id: string, field: 'favorite' | 'mastered', value: boolean) => void; practice: (pool: 'wrong' | 'favorite') => void }) {
  const [search, setSearch] = useState(''); const query = useDeferredValue(search.trim());
  const [course, setCourse] = useState(''); const [type, setType] = useState(''); const [quality, setQuality] = useState(''); const [mastery, setMastery] = useState('pending');
  const [page, setPage] = useState(0); const [expanded, setExpanded] = useState<string | null>(null);
  const items = useMemo(() => bank.questions.filter(q => {
    const record = state.records[q.id];
    return (view !== 'wrong' || (record?.wrong > 0 && (mastery === 'all' || (mastery === 'mastered' ? record.mastered : !record.mastered)))) &&
      (view !== 'favorites' || record?.favorite) && (!course || q.courses.includes(Number(course))) && (!type || q.type === type) && (!quality || q.verification === quality) &&
      (!query || `${q.number} ${q.stem} ${q.options.join(' ')} ${q.answerDisplay} ${q.note}`.toLowerCase().includes(query.toLowerCase()));
  }), [bank, state.records, view, course, type, quality, mastery, query]);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(items.length / 20) - 1));
  return <>
    {view === 'bank' && <p className="library-policy-note small muted">政策题按题干及原题库所引版本学习。</p>}
    <div className="library-controls panel"><label className="search-field"><Search size={20}/><input value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} placeholder="搜索题干、选项或解析" aria-label="搜索题库"/></label><select aria-label="筛选专题" value={course} onChange={e => { setCourse(e.target.value); setPage(0); }}><option value="">全部专题</option>{bank.courses.map(c => <option key={c.number} value={c.number}>{c.number}. {c.name}</option>)}</select><select aria-label="筛选题型" value={type} onChange={e => { setType(e.target.value); setPage(0); }}><option value="">全部题型</option>{['单选题', '多选题', '判断题', '填空题'].map(t => <option key={t}>{t}</option>)}</select><select aria-label="答案状态" value={quality} onChange={e => { setQuality(e.target.value); setPage(0); }}><option value="">全部答案状态</option>{Object.entries(verificationLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
    <div className="list-heading"><span>共 {items.length} 道题</span>{view === 'wrong' && <select aria-label="掌握状态" value={mastery} onChange={e => { setMastery(e.target.value); setPage(0); }}><option value="pending">待巩固</option><option value="mastered">已掌握</option><option value="all">全部错题</option></select>}{view !== 'bank' && <button className="primary" onClick={() => practice(view === 'wrong' ? 'wrong' : 'favorite')} disabled={!items.length}>{view === 'wrong' ? '练习待巩固错题' : '练习收藏题目'}</button>}</div>
    <div className="library-list panel">{items.length ? items.slice(currentPage * 20, currentPage * 20 + 20).map(q => <article className="library-row" key={q.id}>
      <div className="row-meta"><span>#{q.number} · {q.type} · {q.courses.map(number => bank.courses.find(c => c.number === number)?.name).filter(Boolean).join(' · ')}</span><span className={q.verification === 'question_issue' ? 'caution-text' : ''}>{verificationLabels[q.verification]}</span></div>
      <button className="question-expand" onClick={() => setExpanded(expanded === q.id ? null : q.id)} aria-expanded={expanded === q.id}><span>{q.stem}</span><ChevronDown size={20}/></button>
      {expanded === q.id && <div className="library-detail"><ol type="A">{q.options.map((o, i) => <li key={i}>{o}</li>)}</ol><Explanation question={q}/></div>}
      <div className="row-actions"><button className={`text-button ${state.records[q.id]?.favorite ? 'is-favorite' : ''}`} onClick={() => mark(q.id, 'favorite', !state.records[q.id]?.favorite)}><Star size={17} fill={state.records[q.id]?.favorite ? 'currentColor' : 'none'}/>{state.records[q.id]?.favorite ? '取消收藏' : '收藏'}</button>{view === 'wrong' && <button className="text-button" onClick={() => mark(q.id, 'mastered', !state.records[q.id]?.mastered)}><Check size={17}/>{state.records[q.id]?.mastered ? '改为待巩固' : '标为已掌握'}</button>}<button className="text-button" onClick={() => setExpanded(expanded === q.id ? null : q.id)}>{expanded === q.id ? '收起解析' : '查看解析'}</button></div>
    </article>) : <div className="empty"><h3>{view === 'wrong' ? '这里暂时没有待复习的题目' : view === 'favorites' ? '把想再看的题目收藏在这里' : '没有找到符合条件的题目'}</h3><p>可以调整筛选条件，或回到自主练习开始答题。</p></div>}</div>
    {items.length > 20 && <div className="pagination"><button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>上一页</button><span>{currentPage + 1} / {Math.ceil(items.length / 20)}</span><button disabled={(currentPage + 1) * 20 >= items.length} onClick={() => setPage(currentPage + 1)}>下一页</button></div>}
  </>;
}
