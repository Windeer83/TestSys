import { useState, type FormEvent, useEffect, useRef } from 'react';
import { X, LogOut, Download, KeyRound } from 'lucide-react';
import { api, downloadJSON } from './api';

export function Account({ username, close, changed }: { username: string | null; close: () => void; changed: () => Promise<void> }) {
  const [mode, setMode] = useState<'login' | 'register' | 'password'>(username ? 'password' : 'login');
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false); const [success, setSuccess] = useState('');
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const data = Object.fromEntries(new FormData(e.currentTarget));
    if (mode === 'register' && data.password !== data.confirm) { setError('两次输入的密码不一致'); return; }
    setBusy(true); setError('');
    try {
      await api(`/auth/${mode}`, data); await changed();
      if (mode === 'password') setSuccess('密码已修改，其他设备需要重新登录。'); else close();
    } catch (e) { setError((e as Error).message); } finally { setBusy(false); }
  }
  async function logout() { setBusy(true); try { await api('/auth/logout', {}); await changed(); close(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } }
  async function backup() { try { downloadJSON(await api('/export'), `电力交易学习记录-${new Date().toISOString().slice(0, 10)}.json`); } catch (e) { setError((e as Error).message); } }
  return <dialog ref={ref} className="account-dialog" onCancel={close} onClick={e => { if (e.target === ref.current) close(); }}>
    <button className="icon close" onClick={close} aria-label="关闭"><X /></button>
    <h2>{username ? '我的账号' : mode === 'login' ? '欢迎回来' : '开始你的学习记录'}</h2>
    <p className="muted">{username ? `已登录为 ${username}` : '登录后，在手机和电脑间同步练习进度。'}</p>
    {!username && <div className="tabs"><button className={mode === 'login' ? 'active' : ''} onClick={() => { setMode('login'); setError(''); }}>登录</button><button className={mode === 'register' ? 'active' : ''} onClick={() => { setMode('register'); setError(''); }}>注册账号</button></div>}
    <form onSubmit={submit} key={mode}>
      {!username && <label>用户名<input name="username" autoComplete="username" required minLength={2} maxLength={24} autoFocus placeholder="2–24 位文字、数字或下划线" /></label>}
      {username && <label>原密码<input name="currentPassword" type="password" autoComplete="current-password" required maxLength={128}/></label>}
      <label>{username ? '新密码' : '密码'}<input name="password" type="password" autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'login' ? 1 : 8} maxLength={128} placeholder={mode === 'login' ? '输入密码' : '至少 8 位'}/></label>
      {mode === 'register' && <label>确认密码<input name="confirm" type="password" autoComplete="new-password" required minLength={8} maxLength={128}/></label>}
      {error && <p className="error" role="alert">{error}</p>}{success && <p className="success" role="status">{success}</p>}
      <button className="primary full" disabled={busy}>{username ? <><KeyRound size={18}/> 修改密码</> : mode === 'login' ? '登录并同步' : '注册并保留当前进度'}</button>
    </form>
    {username ? <div className="account-actions"><button onClick={backup}><Download size={18}/> 导出学习记录</button><button onClick={logout} disabled={busy}><LogOut size={18}/> 退出登录</button></div> : <p className="small muted">当前访客的练习、错题和收藏会合并到登录的账号。请记住用户名和密码。</p>}
  </dialog>;
}
