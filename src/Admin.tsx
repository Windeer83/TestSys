import { useDeferredValue, useEffect, useRef, useState, type FormEvent } from 'react';
import { Download, Upload, ShieldCheck, LogOut, Pencil, X } from 'lucide-react';
import { api, downloadJSON } from './api';
import type { Bank, Question } from './types';

type Validation = { valid: boolean; total: number; errors: unknown[] };

export function Admin({ bank, changed }: { bank: Bank; changed: () => Promise<void> }) {
  const [auth, setAuth] = useState<{ authenticated: boolean; configured: boolean }>();
  const [error, setError] = useState(''); const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false);
  const [json, setJson] = useState(''); const [validation, setValidation] = useState<Validation>();
  const [search, setSearch] = useState(''); const query = useDeferredValue(search.trim().toLowerCase());
  const [page, setPage] = useState(0); const [edit, setEdit] = useState<Question>();
  const editDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => { if (edit) editDialog.current?.showModal(); }, [edit]);
  useEffect(() => { void api<{ authenticated: boolean; configured: boolean }>('/admin/state').then(setAuth).catch(e => setError(e.message)); }, []);
  async function action(run: () => Promise<void>) {
    if (busy) return; setBusy(true); setError(''); setMessage('');
    try { await run(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  function login(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const data = Object.fromEntries(new FormData(e.currentTarget));
    void action(async () => { await api('/admin/login', data); setAuth({ authenticated: true, configured: true }); });
  }
  function validate() {
    setValidation(undefined);
    void action(async () => { const result = await api<Validation>('/admin/bank/validate', JSON.parse(json)); setValidation(result); });
  }
  function importBank() {
    if (!validation?.valid) return;
    void action(async () => { const result = await api<{ imported: number; total: number }>('/admin/bank/import', JSON.parse(json)); await changed(); setJson(''); setValidation(undefined); setMessage(`已导入 ${result.imported} 道题，当前题库共 ${result.total} 道。`); });
  }
  function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); if (!edit) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const options = String(values.options).split('\n').map(s => s.trim()).filter(Boolean);
    const answer = edit.type === '填空题' ? String(values.answer).trim() : String(values.answer).trim().toUpperCase().replace(/[\s,，]/g, '');
    void action(async () => {
      await api(`/admin/questions/${encodeURIComponent(edit.id)}`, { stem: String(values.stem).trim(), options, answer, answerDisplay: answer, note: String(values.note).trim() }, 'PATCH');
      await changed(); setEdit(undefined); setMessage('题目已保存。');
    });
  }
  const items = bank.questions.filter(q => !query || `${q.id} ${q.number} ${q.stem} ${q.note}`.toLowerCase().includes(query));
  const currentPage = Math.min(page, Math.max(0, Math.ceil(items.length / 20) - 1));
  return <div className="admin-page">
    {error && <p className="message error" role="alert">{error}</p>}{message && <p className="message success" role="status">{message}</p>}
    {!auth ? <p className="panel admin-loading">正在确认管理权限…</p> : !auth.configured ? <section className="panel admin-login"><ShieldCheck size={32}/><h2>题库管理尚未启用</h2><p className="muted">在应用环境变量中设置 ADMIN_USERNAME 和 ADMIN_PASSWORD 后，即可登录管理题库。</p></section> : !auth.authenticated ? <section className="panel admin-login"><ShieldCheck size={32}/><h2>管理员登录</h2><p className="muted">使用管理员账号维护题库、答案和解析。</p><form onSubmit={login}><label>管理员账号<input name="username" autoComplete="username" required/></label><label>密码<input name="password" type="password" autoComplete="current-password" required/></label><button className="primary" disabled={busy}>登录题库管理</button></form></section> : <>
      <div className="admin-toolbar"><p>共 {bank.questions.length} 道题 · {bank.questions.filter(q => q.enabled === false).length} 道已停用</p><button disabled={busy} onClick={() => void action(async () => downloadJSON(await api('/admin/bank'), `电力与碳管理题库-${new Date().toISOString().slice(0, 10)}.json`))}><Download size={17}/>导出题库</button><button disabled={busy} onClick={() => void action(async () => { await api('/admin/logout', {}); setAuth({ authenticated: false, configured: true }); })}><LogOut size={17}/>退出管理</button></div>
      <details className="panel admin-import"><summary><Upload size={18}/>导入题库 JSON</summary><div><p className="small muted">支持题目数组或包含 questions 的 JSON。相同题号更新原题，新增题号加入题库。</p><label className="admin-upload">选择 JSON 文件<input type="file" accept=".json,application/json" disabled={busy} onChange={e => { const file = e.target.files?.[0]; if (file) void action(async () => { if (file.size > 8 * 1024 * 1024) throw new Error('请选择小于 8 MB 的题库文件'); setJson(await file.text()); setValidation(undefined); }); }}/></label><textarea aria-label="题库 JSON" value={json} onChange={e => { setJson(e.target.value); setValidation(undefined); }} placeholder={'[{ "id": "power-1201", "stem": "题干", ... }]'} rows={7}/>{validation && <div className={validation.valid ? 'success' : 'error'} role="status">{validation.valid ? `校验通过，共 ${validation.total} 道题。` : `校验未通过：${validation.errors.map(e => typeof e === 'string' ? e : JSON.stringify(e)).join('；')}`}</div>}<div className="admin-actions"><button disabled={busy || !json.trim()} onClick={validate}>校验题库</button><button className="primary" disabled={busy || !validation?.valid} onClick={importBank}>确认导入</button></div></div></details>
      <label className="admin-search">查找题目<input aria-label="管理题库搜索" value={search} onChange={e => { setSearch(e.target.value); setPage(0); }} placeholder="输入题号、题干或解析关键词"/></label>
      <div className="panel admin-list">{items.slice(currentPage * 20, currentPage * 20 + 20).map(q => <article key={q.id} className="admin-row"><div><p className="small muted">{q.id} · {q.type} · {q.enabled === false ? '已停用' : '使用中'}</p><p>{q.stem}</p></div><div className="admin-actions"><button disabled={busy} onClick={() => setEdit(q)}><Pencil size={15}/>编辑</button><button disabled={busy} onClick={() => void action(async () => { await api(`/admin/questions/${encodeURIComponent(q.id)}`, { enabled: q.enabled === false }, 'PATCH'); await changed(); setMessage(q.enabled === false ? '题目已启用。' : '题目已停用，新练习将跳过此题。'); })}>{q.enabled === false ? '启用' : '停用'}</button></div></article>)}{!items.length && <p className="empty">没有符合条件的题目</p>}</div>
      {items.length > 20 && <div className="pagination"><button disabled={!currentPage} onClick={() => setPage(currentPage - 1)}>上一页</button><span>{currentPage + 1} / {Math.ceil(items.length / 20)}</span><button disabled={(currentPage + 1) * 20 >= items.length} onClick={() => setPage(currentPage + 1)}>下一页</button></div>}
      {edit && <dialog ref={editDialog} className="admin-edit panel" onCancel={e => { if (busy) e.preventDefault(); else setEdit(undefined); }} onClick={e => { if (e.target === e.currentTarget && !busy) setEdit(undefined); }} aria-labelledby="edit-title"><div className="admin-edit-heading"><h2 id="edit-title">编辑 {edit.id}</h2><button aria-label="关闭编辑" disabled={busy} onClick={() => setEdit(undefined)}><X size={20}/></button></div><form key={edit.id} onSubmit={save}><label>题干<textarea name="stem" required defaultValue={edit.stem} rows={4}/></label><label>选项（每行一个，按 A、B、C… 排列）<textarea name="options" defaultValue={edit.options.join('\n')} rows={5} required={edit.type !== '填空题'}/></label><label>正确答案{edit.type === '多选题' ? '（例如 ABC）' : ''}<input name="answer" required defaultValue={edit.answer || ''}/></label><label>题目解析<textarea name="note" required defaultValue={edit.note} rows={7}/></label>{error && <p className="error" role="alert">{error}</p>}<button className="primary" disabled={busy}>保存题目与解析</button></form></dialog>}
    </>}
  </div>;
}
