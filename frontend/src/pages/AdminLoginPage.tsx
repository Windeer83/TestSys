import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { setAdminToken } from '../utils/adminAuth';

export default function AdminLoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async () => {
    try {
      setLoading(true);
      setError('');
      const res = await api.post('/admin-auth/login', { username, password });
      setAdminToken(res.data.token);
      navigate('/admin', { replace: true });
    } catch (err) {
      console.error('管理员登录失败', err);
      setError('账号或密码错误');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-white grid place-items-center px-4">
      <div className="w-full max-w-md rounded-3xl border border-white/10 bg-white/5 p-8">
        <div className="mb-6">
          <div className="text-sm text-slate-400">管理员登录</div>
          <h1 className="text-3xl font-bold">题库管理入口</h1>
        </div>
        {error && <div className="mb-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}
        <div className="space-y-4">
          <input className="w-full rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="用户名" />
          <input type="password" className="w-full rounded-xl bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="密码" />
          <button onClick={submit} disabled={loading} className="w-full rounded-xl bg-indigo-500 px-4 py-3 font-medium hover:bg-indigo-400 disabled:opacity-50">
            {loading ? '登录中...' : '登录'}
          </button>
          <Link to="/" className="block text-center text-sm text-slate-400 hover:text-white">返回首页</Link>
        </div>
      </div>
    </div>
  );
}
