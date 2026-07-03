import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import { api } from '../services/api';

type TestSession = {
  id: string;
  totalCount: number;
  correctCount: number;
  wrongCount: number;
  score: number;
  accuracy: number;
  startedAt: string;
  endedAt?: string | null;
};

export default function TestHistoryPage() {
  const [sessions, setSessions] = useState<TestSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/test/history')
      .then((res) => setSessions(res.data.sessions ?? []))
      .catch((err) => {
        console.error('????????', err);
        setError('?????????????????????');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <Layout>
      <section className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-sm text-cyan-300">????</div>
            <h2 className="mt-1 text-3xl font-bold">????????</h2>
          </div>
          <div className="flex gap-2">
            <Link to="/test" className="rounded-lg bg-cyan-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-cyan-400">???</Link>
            <Link to="/" className="rounded-lg border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</Link>
          </div>
        </div>

        {error && <div className="mb-6 rounded-lg border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}

        {loading ? (
          <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center text-slate-300">???...</div>
        ) : sessions.length === 0 ? (
          <div className="rounded-lg border border-white/10 bg-white/5 p-8 text-center text-slate-300">????????????????</div>
        ) : (
          <div className="space-y-4">
            {sessions.map((session) => (
              <div key={session.id} className="rounded-lg border border-white/10 bg-white/5 p-5">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <Metric label="???" value={session.totalCount} />
                  <Metric label="??" value={session.correctCount} />
                  <Metric label="??" value={session.wrongCount} />
                  <Metric label="??" value={`${session.score} ?`} />
                  <Metric label="???" value={`${(session.accuracy * 100).toFixed(1)}%`} />
                </div>
                <div className="mt-4 text-sm text-slate-400">
                  ???{new Date(session.startedAt).toLocaleString()} ? ???{session.endedAt ? new Date(session.endedAt).toLocaleString() : '???'}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </Layout>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-white/10 bg-slate-950/60 p-4">
      <div className="text-sm text-slate-400">{label}</div>
      <div className="mt-2 text-xl font-bold text-cyan-300">{value}</div>
    </div>
  );
}
