import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';

export default function StatsPage() {
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/statistics/summary').then((res) => setSummary(res.data)).catch((err) => {
      console.error('????????', err);
      setError('?????????????????????');
    }).finally(() => setLoading(false));
  }, []);

  return (
    <Layout>
      <section className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="text-sm text-cyan-300">????</div>
            <h2 className="mt-1 text-3xl font-bold">??????</h2>
          </div>
          <Link to="/" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</Link>
        </div>

        {error && <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}

        {loading ? (
          <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center text-slate-300">???...</div>
        ) : (
          <div className="grid gap-4 md:grid-cols-4">
            <Metric label="????" value={summary?.answerCount ?? 0} />
            <Metric label="????" value={summary?.wrongCount ?? 0} />
            <Metric label="???" value={summary?.dueWrongCount ?? 0} />
            <Metric label="?????" value={`${Math.round((summary?.accuracy ?? 0) * 100)}%`} />
          </div>
        )}
      </section>
    </Layout>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-6">
      <div className="text-sm text-slate-400">{label}</div>
      <div className="mt-2 text-3xl font-bold text-cyan-300">{value}</div>
    </div>
  );
}
