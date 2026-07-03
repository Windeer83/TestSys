import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';
import { getRegisterIdentity } from '../utils/auth';
import { setSession } from '../utils/auth';

type Mode = 'login' | 'register';

export default function LoginPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  const submit = async () => {
    setLoading(true);
    setMessage('');
    try {
      const payload = mode === 'register'
        ? { username, password, displayName, anonymousUserId: getRegisterIdentity() }
        : { username, password };
      const res = await api.post(mode === 'register' ? '/auth/register' : '/auth/login', payload);
      setSession(res.data.token, res.data.user);
      navigate('/', { replace: true });
    } catch (error: any) {
      setMessage(error?.response?.data?.message ?? '操作失败，请稍后再试');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <section className="mx-auto max-w-md px-4 py-10 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-white/10 bg-white/5 p-6">
          <div className="mb-6">
            <div className="text-sm text-cyan-300">{mode === 'login' ? '账号登录' : '注册账号'}</div>
            <h1 className="mt-2 text-2xl font-bold">{mode === 'login' ? '继续你的刷题记录' : '把当前记录绑定到账号'}</h1>
          </div>

          <div className="mb-5 grid grid-cols-2 rounded-lg bg-slate-900 p-1 text-sm">
            <button onClick={() => setMode('login')} className={`rounded-md py-2 ${mode === 'login' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'}`}>登录</button>
            <button onClick={() => setMode('register')} className={`rounded-md py-2 ${mode === 'register' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'}`}>注册</button>
          </div>

          {message && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">{message}</div>}

          <div className="space-y-4">
            <input
              className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-cyan-400"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="用户名"
              autoComplete="username"
            />
            {mode === 'register' && (
              <input
                className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-cyan-400"
                value={displayName}
                onChange={(event) => setDisplayName(event.target.value)}
                placeholder="昵称（可选）"
                autoComplete="nickname"
              />
            )}
            <input
              type="password"
              className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10 focus:ring-cyan-400"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="密码"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            />
            <button
              onClick={submit}
              disabled={loading}
              className="w-full rounded-lg bg-cyan-500 px-4 py-3 font-medium text-slate-950 hover:bg-cyan-400 disabled:opacity-50"
            >
              {loading ? '处理中...' : mode === 'login' ? '登录' : '注册并绑定当前记录'}
            </button>
            <Link to="/" className="block text-center text-sm text-slate-400 hover:text-white">返回首页</Link>
          </div>
        </div>
      </section>
    </Layout>
  );
}
