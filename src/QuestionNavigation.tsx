import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Session } from './types';

const pageSize = 20;

export function QuestionNavigation({ session, busy, move }: { session: Session; busy: boolean; move: (index: number) => void }) {
  const [page, setPage] = useState(Math.floor(session.current / pageSize));
  const [target, setTarget] = useState(String(session.current + 1));
  useEffect(() => { setPage(Math.floor(session.current / pageSize)); setTarget(String(session.current + 1)); }, [session.id, session.current]);
  const paginated = session.ids.length > pageSize;
  const first = page * pageSize;
  const end = Math.min(first + pageSize, session.ids.length);
  return <>
    <div className="answer-grid">{session.ids.slice(first, end).map((id, offset) => {
      const index = first + offset;
      return <button key={id} className={`${index === session.current ? 'current' : ''} ${session.answers[id] ? 'answered' : ''} ${session.mode === 'practice' && session.graded[id] === false ? 'missed' : ''}`} onClick={() => move(index)} disabled={busy} aria-label={`跳转第 ${index + 1} 题`} aria-current={index === session.current ? 'step' : undefined}>{index + 1}</button>;
    })}</div>
    {paginated && <div className="question-navigation">
      <div className="question-pages"><button aria-label="上一组题号" onClick={() => setPage(page - 1)} disabled={busy || page === 0}><ChevronLeft size={17}/></button><span>{first + 1}–{end} / {session.ids.length}</span><button aria-label="下一组题号" onClick={() => setPage(page + 1)} disabled={busy || end === session.ids.length}><ChevronRight size={17}/></button></div>
      <form onSubmit={e => { e.preventDefault(); const index = Number(target) - 1; if (Number.isInteger(index) && index >= 0 && index < session.ids.length) move(index); }}>
        <label htmlFor="jump-question">跳至</label><input id="jump-question" aria-label="跳转题号" type="number" min={1} max={session.ids.length} step={1} required value={target} onChange={e => setTarget(e.target.value)} disabled={busy}/><span>题</span><button disabled={busy}>跳转</button>
      </form>
    </div>}
  </>;
}
