import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Layout from '../components/Layout';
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
    } catch (err: any) {
      console.error('???????', err);
      setError(err?.response?.data?.message ?? '???????');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Layout>
      <section className="mx-auto max-w-md px-4 py-10 sm:px-6 lg:px-8">
        <div className="rounded-lg border border-white/10 bg-white/5 p-6">
          <div className="mb-6">
            <div className="text-sm text-cyan-300">?????</div>
            <h1 className="mt-2 text-2xl font-bold">??????</h1>
          </div>
          {error && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}
          <div className="space-y-4">
            <input className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" value={username} onChange={(event) => setUsername(event.target.value)} placeholder="???" />
            <input type="password" className="w-full rounded-lg bg-slate-900 px-4 py-3 outline-none ring-1 ring-white/10" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="??" />
            <button onClick={submit} disabled={loading} className="w-full rounded-lg bg-cyan-500 px-4 py-3 font-medium text-slate-950 hover:bg-cyan-400 disabled:opacity-50">
              {loading ? '???...' : '??'}
            </button>
            <Link to="/" className="block text-center text-sm text-slate-400 hover:text-white">????</Link>
          </div>
        </div>
      </section>
    </Layout>
  );
}
