import { useEffect, useMemo, useRef, useState } from 'react';
import { BookOpen, Pencil, FileText, SquareX, Star, Clock3, Layers, UserRound, ChevronRight, RefreshCw, CheckCircle2, AlertCircle, Zap } from 'lucide-react';
import { api } from './api';
import type { Bank, Options, Question, Session, State, View } from './types';
import { Account } from './Account';
import { QuestionCard } from './QuestionCard';
import { QuestionNavigation } from './QuestionNavigation';
import { Library } from './Library';
import { HistoryPage } from './History';
import { Admin } from './Admin';

const navigation = [
  { id: 'practice', label: '自主练习', icon: Pencil }, { id: 'exam', label: '模拟测试', icon: FileText },
  { id: 'wrong', label: '错题本', icon: SquareX }, { id: 'favorites', label: '我的收藏', icon: Star },
  { id: 'history', label: '学习记录', icon: Clock3 }, { id: 'bank', label: '题库浏览', icon: Layers },
] as const;
const defaults: Options = { mode: 'practice', course: '', type: '', count: 20, order: 'sequence', pool: 'all', minutes: 20 };
let bootstrap: Promise<[Bank, State]> | undefined;
function preview(bank: Bank): Session { return { id: 'preview', mode: 'practice', ids: bank.questions.filter(q => q.enabled !== false).map(q => q.id), answers: {}, graded: {}, current: 0, status: 'active', created: Date.now(), updated: 0, deadline: null, options: defaults }; }
function timeLeft(deadline: number, now: number) { const n = Math.max(0, Math.ceil((deadline - now) / 1000)); return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`; }

export function App() {
  const [bank, setBank] = useState<Bank>(); const [state, setState] = useState<State>();
  const [view, setView] = useState<View>(location.pathname.startsWith('/admin') || location.hash === '#admin' ? 'admin' : 'practice'); const [session, setSession] = useState<Session>();
  const [selected, setSelected] = useState(''); const [options, setOptions] = useState<Options>(defaults);
  const [busy, setBusy] = useState(false); const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [account, setAccount] = useState(false); const [now, setNow] = useState(Date.now());
  const [expandedSettings, setExpandedSettings] = useState(false);
  const questionsById = useMemo(() => new Map(bank?.questions.map(q => [q.id, q])), [bank]);
  const activeBank = useMemo(() => bank && ({ ...bank, questions: bank.questions.filter(q => q.enabled !== false) }), [bank]);
  const overview = useMemo(() => {
    const records = Object.values(state?.records || {});
    const attempts = records.reduce((total, r) => total + r.correct + r.wrong, 0);
    return { practiced: records.filter(r => r.attempts > 0).length, wrong: records.filter(r => r.wrong > 0 && !r.mastered).length, accuracy: attempts ? `${Math.round(records.reduce((total, r) => total + r.correct, 0) / attempts * 100)}%` : '—' };
  }, [state?.records]);
  const draftQueue = useRef<Promise<Session | undefined>>(Promise.resolve(undefined));
  const live = useRef({ session, selected, busy, state }); live.current = { session, selected, busy, state };
  const filtersRef = useRef<HTMLDivElement>(null); const noticeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function notify(message: string) { setNotice(message); clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(''), 4500); }
  function accept(s: Session) { setSession(s); setSelected(s.answers[s.ids[s.current]] || ''); }
  async function refresh(restore = false) {
    const value = await api<State>('/state'); setState(value);
    if (restore && bank) { const active = value.active.find(s => s.mode === 'practice'); accept(active || preview(bank)); setView('practice'); }
    return value;
  }
  useEffect(() => {
    let mounted = true;
    bootstrap ??= Promise.all([api<Bank>('/bank'), api<State>('/state')]);
    bootstrap.then(([b, s]) => { if (mounted) { setBank(b); setState(s); accept(s.active.find(x => x.mode === 'practice') || preview(b)); } }).catch(e => { if (mounted) setError(e.message); bootstrap = undefined; });
    return () => { mounted = false; };
  }, []);
  useEffect(() => {
    if (!bank) return;
    let disposed = false;
    const sync = async () => {
      if (document.hidden || live.current.busy) return;
      try {
        const value = await api<State>('/state'); if (disposed) return;
        let currentBank = bank;
        if (value.bankVersion !== bank.version) {
          currentBank = await api<Bank>('/bank');
          if (disposed) return;
          setBank(currentBank);
        }
        const prior = live.current;
        setState(value);
        if (prior.state && prior.state.user.id !== value.user.id) { accept(value.active.find(s => s.mode === 'practice') || preview(currentBank)); setView('practice'); setError('登录状态已变化，请确认当前账号。'); return; }
        const s = prior.session;
        if (s?.id === 'preview' && currentBank !== bank) { accept(preview(currentBank)); return; }
        const remote = value.active.find(x => x.id === s?.id);
        if (remote && s && remote.updated > s.updated && prior.selected === (s.answers[s.ids[s.current]] || '')) accept(remote);
        else if (s && s.id !== 'preview' && s.status === 'active' && !remote && value.history.some(h => h.id === s.id)) accept(await api<Session>(`/sessions/${s.id}`));
      } catch { if (!disposed) setError('暂时无法连接服务，记录未同步。连接恢复后请重试。'); }
    };
    const timer = setInterval(sync, 10000); window.addEventListener('focus', sync);
    return () => { disposed = true; clearInterval(timer); window.removeEventListener('focus', sync); };
  }, [bank]);
  useEffect(() => {
    if (!session || session.mode !== 'exam' || session.status !== 'active' || busy || questionsById.get(session.ids[session.current])?.type !== '填空题' || selected === (session.answers[session.ids[session.current]] || '')) return;
    const timer = setTimeout(() => {
      void saveExamText(session, selected).then(saved => {
        if (live.current.busy || live.current.session?.id !== saved.id) return;
        if (saved.status !== 'active') { accept(saved); void refresh(); return; }
        setSession(prior => prior?.id === saved.id ? { ...prior, answers: saved.answers, updated: saved.updated } : prior);
      }).catch(e => setError(`填空答案未保存：${e.message}`));
    }, 600);
    return () => clearTimeout(timer);
  }, [selected, session, bank, busy]);
  useEffect(() => {
    if (!session?.deadline || session.status !== 'active') return;
    const timer = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(timer);
  }, [session?.deadline, session?.status]);
  useEffect(() => {
    if (session?.deadline && session.deadline <= now && session.status === 'active' && !busy) {
      void act(async () => { await flushExamText(session); accept(await api<Session>(`/sessions/${session.id}/finish`, {})); await refresh(); notify('测试时间已到，已自动交卷。'); });
    }
  }, [now, session?.deadline, session?.status, busy]);
  async function act(fn: () => Promise<void>) { if (live.current.busy) return; live.current.busy = true; setBusy(true); setError(''); try { await fn(); } catch (e) { setError((e as Error).message); } finally { live.current.busy = false; setBusy(false); } }
  function saveExamText(s: Session, value: string) {
    const questionId = s.ids[s.current];
    const pending = draftQueue.current.catch(() => undefined).then(() => api<Session>(`/sessions/${s.id}/answer`, { questionId, answer: value.trim() ? value : '' }));
    draftQueue.current = pending;
    return pending;
  }
  async function flushExamText(s: Session | undefined) {
    if (s?.mode === 'exam' && s.status === 'active' && questionsById.get(s.ids[s.current])?.type === '填空题') return saveExamText(s, live.current.selected);
    await draftQueue.current.catch(() => undefined);
    return s;
  }
  async function ensureSession() {
    if (!session || session.id === 'preview') {
      let s = await api<Session>('/sessions', defaults);
      if (session?.current) s = await api<Session>(`/sessions/${s.id}/position`, { current: session.current });
      setSession(s); return s;
    }
    return session;
  }
  function switchView(next: View) {
    void act(async () => {
      await flushExamText(session); const fresh = await refresh(); setView(next);
      if (next === 'practice' || next === 'exam') {
        const active = fresh.active.find(x => x.mode === next);
        if (active) accept(active); else if (next === 'practice' && bank) accept(preview(bank)); else { setSession(undefined); setSelected(''); }
        setOptions(o => ({ ...o, mode: next, pool: 'all' }));
      }
    });
  }
  function start(overrides: Partial<Options> = {}) {
    const chosen = { ...options, ...overrides };
    const old = state?.active.find(s => s.mode === chosen.mode);
    if (old && !window.confirm('开始新一轮会归档当前未完成的练习。已提交的答案和错题会保留，是否继续？')) return;
    void act(async () => {
      await flushExamText(session);
      const s = await api<Session>('/sessions', chosen); accept(s); setView(chosen.mode); setOptions(chosen); await refresh();
      if (chosen.mode === 'exam' && s.ids.length < chosen.count) notify(`当前条件下共有 ${s.ids.length} 道可用题，已全部加入。`);
    });
  }
  function select(letter: string) {
    if (!session || !bank || busy) return;
    const q = questionsById.get(session.ids[session.current])!;
    if (q.type === '填空题') { setSelected(letter); return; }
    const value = q.type === '多选题' ? (selected.includes(letter) ? selected.replace(letter, '') : [...selected, letter].sort().join('')) : letter;
    setSelected(value);
    if (session.mode === 'exam') void act(async () => { const s = await api<Session>(`/sessions/${session.id}/answer`, { questionId: q.id, answer: value }); setSession(s); if (s.status !== 'active') { accept(s); await refresh(); } });
  }
  function submit() {
    if (!selected.trim()) return;
    void act(async () => {
      const s = await ensureSession();
      const updated = s.mode === 'exam' && questionsById.get(s.ids[s.current])?.type === '填空题' ? await saveExamText(s, selected) : await api<Session>(`/sessions/${s.id}/answer`, { questionId: s.ids[s.current], answer: selected });
      accept(updated); await refresh();
    });
  }
  function move(index: number) {
    if (!session || index < 0 || index >= session.ids.length) return;
    if (session.id === 'preview') { accept({ ...session, current: index }); return; }
    void act(async () => { await flushExamText(session); accept(await api<Session>(`/sessions/${session.id}/position`, { current: index })); });
  }
  function next() {
    if (!session || session.current >= session.ids.length - 1 || busy) return;
    if (session.mode !== 'practice' || session.status !== 'active' || Object.hasOwn(session.graded, session.ids[session.current]) || !selected.trim()) { move(session.current + 1); return; }
    void act(async () => {
      const s = await ensureSession(); const questionId = s.ids[s.current];
      const judged = await api<Session>(`/sessions/${s.id}/answer`, { questionId, answer: selected });
      accept(judged); await refresh();
      if (judged.graded[questionId] === true) accept(await api<Session>(`/sessions/${s.id}/position`, { current: s.current + 1 }));
      else notify(judged.graded[questionId] === false ? '本题答错了，先查看答案，再继续下一题。' : '本题不计对错，请先查看辨析。');
    });
  }
  function finish() {
    if (!session) return;
    const answered = Object.keys(session.answers).length;
    if (!window.confirm(session.mode === 'exam' ? `已答 ${answered} / ${session.ids.length} 题。确认交卷并查看成绩？` : `结束本轮练习？已提交的 ${answered} 道题会保存在学习记录中。`)) return;
    void act(async () => { const s = await ensureSession(); await flushExamText(s); accept(await api<Session>(`/sessions/${s.id}/finish`, {})); await refresh(); });
  }
  function mark(id: string, field: 'favorite' | 'mastered', value: boolean) {
    void act(async () => { await api(`/marks/${id}`, { [field]: value }, 'PATCH'); await refresh(); });
  }
  async function accountChanged() { await refresh(true); notify('账号与学习记录已更新。'); }
  async function bankChanged() { const updated = await api<Bank>('/bank'); setBank(updated); if (session?.id === 'preview') accept(preview(updated)); await refresh(); }
  if (!bank || !activeBank || !state) return <main className="loading"><BookOpen size={40}/><h1>电力交易练习册</h1><p>{error || '正在加载题库与学习记录…'}</p>{error && <button onClick={() => location.reload()}>重新连接</button>}</main>;
  const title = view === 'admin' ? '题库管理' : navigation.find(x => x.id === view)!.label;
  const q = session && questionsById.get(session.ids[session.current]) as Question | undefined;
  const answered = session ? Object.keys(session.answers).length : 0;
  const learning = view === 'practice' || view === 'exam';
  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><Zap/><div><strong>电力交易练习册</strong><small>电力交易与碳管理，一站练习</small></div></div>
      <nav aria-label="主导航">{navigation.map(n => <button key={n.id} className={view === n.id ? 'active' : ''} onClick={() => switchView(n.id)} disabled={busy}><n.icon/><span>{n.label}</span>{n.id === 'wrong' && overview.wrong > 0 && <small>{overview.wrong}</small>}</button>)}</nav>
      <div className="sidebar-bottom"><p>电力市场 · 碳管理<button className="text-button admin-entry" onClick={() => switchView('admin')} disabled={busy}>题库管理</button></p><button className="account-button" onClick={() => setAccount(true)} disabled={busy}><UserRound/>{state.user.username || '登录 / 注册'}</button></div>
    </aside>
    <main className="main"><header className="page-header"><div><h1>{title}</h1><p>{view === 'practice' ? `${bank.courses.length} 个专题 · ${activeBank.questions.length} 道题目 · 逐题解析` : view === 'exam' ? '限定时间，完整检验你的复习成果' : view === 'wrong' ? '把薄弱知识点，变成下一次的把握' : view === 'favorites' ? '值得回看的题目，留在这里' : view === 'history' ? '每一次积累，都有迹可循' : view === 'admin' ? '维护题目、答案与解析' : '搜索题目与解析，按专题和题型筛选'}</p></div><button onClick={learning ? () => { setExpandedSettings(!expandedSettings); filtersRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } : () => void act(async () => { await refresh(); notify('学习记录已同步。'); })}>{learning ? '练习设置' : <><RefreshCw size={17}/> 同步记录</>}</button></header>
      {error && <div className="message error" role="alert"><AlertCircle size={19}/><span>{error}</span><button onClick={() => void act(async () => { await refresh(); })}>重试连接</button></div>}
      {notice && <div className="toast" role="status"><CheckCircle2 size={18}/>{notice}</div>}
      {view === 'practice' && <section className="learning-overview" aria-label="学习概览"><div><span>题库总量</span><strong>{activeBank.questions.length.toLocaleString()}<small> 题</small></strong><p>{bank.courses.length} 个专题 · 电力与碳管理</p></div><div><span>已练题目</span><strong>{overview.practiced.toLocaleString()}<small> 题</small></strong><p>按题目累计学习进度</p></div><div><span>累计正确率</span><strong>{overview.accuracy}</strong><p>每一次提交，积累一点进步</p></div><button onClick={() => switchView('wrong')} disabled={busy}><span>待巩固错题</span><strong>{overview.wrong}<small> 题</small></strong><p>进入错题本 <ChevronRight size={14}/></p></button></section>}
      {learning && <>
        <div className={`filters panel ${view === 'practice' ? 'filters-practice' : ''}`} ref={filtersRef}><label>专题<select value={options.course} onChange={e => setOptions({ ...options, course: e.target.value })} aria-label="专题"><option value="">全部专题</option>{bank.courses.map(c => <option key={c.number} value={c.number}>{c.number}. {c.name}</option>)}</select></label><label>题型<select value={options.type} onChange={e => setOptions({ ...options, type: e.target.value })} aria-label="题型"><option value="">全部题型</option>{['单选题', '多选题', '判断题', '填空题'].map(t => <option key={t}>{t}</option>)}</select></label>{view === 'exam' && <label>题量<select value={options.count} onChange={e => setOptions({ ...options, count: Number(e.target.value) })} aria-label="题量">{[10, 20, 30, 50, 100].map(n => <option value={n} key={n}>{n} 题</option>)}</select></label>}{view === 'practice' ? <select value={options.order} onChange={e => setOptions({ ...options, order: e.target.value as Options['order'] })} aria-label="练习顺序"><option value="sequence">顺序练习</option><option value="random">随机练习</option></select> : <select value={options.minutes} onChange={e => setOptions({ ...options, minutes: Number(e.target.value) })} aria-label="测试时长">{[10, 20, 30, 60, 90].map(m => <option key={m} value={m}>{m} 分钟</option>)}</select>}<button className="primary" onClick={() => start({ mode: view === 'exam' ? 'exam' : 'practice' })} disabled={busy}>{view === 'exam' ? '开始测试' : '开始练习'}</button></div>
        {(expandedSettings || view === 'exam') && <div className="setting-note">{view === 'exam' ? `模拟测试采用原题库答案与有来源支持的题目，暂不纳入 ${activeBank.questions.filter(q => q.verification === 'reasoned').length} 道推定答案与 ${activeBank.questions.filter(q => q.verification === 'question_issue').length} 道歧义题。每题等权计分，满分 100 分。答案会自动保存，倒计时到期自动交卷。` : <><label>练习范围 <select value={options.pool} onChange={e => setOptions({ ...options, pool: e.target.value as Options['pool'] })}><option value="all">全部题目</option><option value="wrong">待巩固错题</option><option value="favorite">我的收藏</option></select></label><span>自主练习包含当前条件下的全部题目。设置会在点击“开始练习”后生效。多选题需完整选对；歧义题不计对错。</span></>}</div>}
        {session && q ? <>
          {session.status !== 'active' && <div className="result-summary panel"><div><span>{session.status === 'archived' ? '本轮已归档' : '本轮已完成'}</span><strong>{session.result?.score == null ? '仅供复习' : `${session.result.score}${session.mode === 'exam' ? ' 分' : '% 正确率'}`}</strong></div><p>已答 {session.result?.answered || 0} 题 · 答对 {session.result?.correct || 0} 题 · {session.result?.scored || 0} 题计分{session.result?.excluded ? ` · ${session.result.excluded} 题不计分` : ''}</p><button onClick={() => switchView('history')}>查看学习记录</button></div>}
          <div className="workspace"><div><QuestionCard bank={bank} question={q} session={session} selected={selected} select={select} submit={submit} move={move} next={next} favorite={!!state.records[q.id]?.favorite} toggleFavorite={() => mark(q.id, 'favorite', !state.records[q.id]?.favorite)} busy={busy}/><p className="footnote">提交答案后查看解析；可收藏重点题目，或在错题本中反复练习。</p></div>
            <aside className="progress-panel panel"><div className="progress-heading"><h2>本轮进度</h2><span>{answered} / {session.ids.length}</span></div><progress value={answered} max={session.ids.length}/>{session.deadline && session.status === 'active' && <div className="countdown"><Clock3 size={20}/><span>剩余时间</span><strong>{timeLeft(session.deadline, now)}</strong></div>}
              <QuestionNavigation session={session} busy={busy} move={move}/>
              <div className="legend"><span><i/>未作答</span><span><i className="filled"/>已作答</span></div>
              {session.id !== 'preview' && session.status === 'active' && <button className={session.mode === 'exam' ? 'primary full finish-button' : 'full finish-button'} onClick={finish} disabled={busy}>{session.mode === 'exam' ? '交卷并查看成绩' : '结束本轮练习'}</button>}
              <div className="sync-note">{state.user.username ? <><p>已登录为 <b>{state.user.username}</b>。提交的答案、错题与收藏会同步到账号。</p><span className="small muted">切换设备时，登录同一账号即可继续。</span></> : <><p>登录后，练习进度、错题与收藏会在不同设备间同步。</p><button className="text-button accent" onClick={() => setAccount(true)}>登录并同步<ChevronRight size={20}/></button></>}</div>
            </aside></div>
        </> : <div className="exam-empty panel"><FileText size={44}/><h2>给自己一场专注的模拟测试</h2><p>选择专题、题量与时间，点击“开始测试”。<br/>答题过程中不显示答案，交卷后可以逐题复盘。</p>{state.active.some(x => x.mode === 'exam') && <button onClick={() => accept(state.active.find(x => x.mode === 'exam')!)}>继续未完成的测试</button>}</div>}
      </>}
      {['wrong', 'favorites', 'bank'].includes(view) && <Library key={view} bank={activeBank} state={state} view={view} mark={mark} practice={pool => start({ mode: 'practice', pool, course: '', type: '', order: 'random' })}/>}
      {view === 'admin' && <Admin bank={bank} changed={bankChanged}/>}
      {view === 'history' && <HistoryPage bank={bank} state={state} open={id => void act(async () => { const s = await api<Session>(`/sessions/${id}`); accept(s); setView(s.mode); })}/>}
    </main>{account && <Account username={state.user.username} close={() => setAccount(false)} changed={accountChanged}/>}
  </div>;
}
