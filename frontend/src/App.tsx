import { useEffect, useState } from 'react';
import { Link, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { api } from './services/api';
import { getAnonymousUserId } from './utils/anonymousUser';
import { getCurrentUser } from './utils/auth';
import PracticePage from './pages/PracticePage';
import WrongQuestionsPage from './pages/WrongQuestionsPage';
import StatsPage from './pages/StatsPage';
import AdminPage from './pages/AdminPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminGate from './pages/AdminGate';
import TestPage from './pages/TestPage';
import TestHistoryPage from './pages/TestHistoryPage';
import LoginPage from './pages/LoginPage';

function Home() {
  const [summary, setSummary] = useState<any>(null);
  const user = getCurrentUser();
  const userId = user?.id ?? getAnonymousUserId();

  useEffect(() => {
    api.get('/statistics/summary').then((res) => setSummary(res.data)).catch(() => setSummary(null));
  }, []);

  const cards = [
    { to: '/practice', title: '????', desc: '??????????????????' },
    { to: '/test', title: '????', desc: '????????????????????' },
    { to: '/wrong', title: '????', desc: '?????????????????' },
    { to: '/test-history', title: '????', desc: '??????????????' },
    { to: '/admin-entry', title: '????', desc: '??????????????' },
  ];

  return (
    <Layout>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            <div>
              <div className="text-sm text-cyan-300">????????</div>
              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">????????????</h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
                ?????????????????????????????????????????????
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/practice" className="rounded-lg bg-cyan-500 px-5 py-3 font-medium text-slate-950 hover:bg-cyan-400">
                ????
              </Link>
              <Link to={user ? '/wrong' : '/login'} className="rounded-lg border border-white/10 bg-white/5 px-5 py-3 font-medium hover:bg-white/10">
                {user ? '????' : '????'}
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Metric label="????" value={summary?.answerCount ?? 0} />
              <Metric label="????" value={summary?.wrongCount ?? 0} />
              <Metric label="???" value={summary?.dueWrongCount ?? 0} accent />
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="text-sm text-slate-400">????</div>
            <div className="mt-2 break-all font-mono text-sm text-cyan-200">{userId}</div>
            <div className="mt-4 text-sm leading-6 text-slate-300">
              {user ? '????????????????????????????????' : '????????????????????????????'}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-7xl gap-4 px-4 pb-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-5 lg:px-8">
        {cards.map((card) => (
          <Link key={card.to} to={card.to} className="rounded-lg border border-white/10 bg-white/5 p-5 transition hover:-translate-y-0.5 hover:border-cyan-400/40 hover:bg-white/10">
            <div className="font-semibold text-white">{card.title}</div>
            <div className="mt-2 text-sm leading-6 text-slate-400">{card.desc}</div>
          </Link>
        ))}
      </section>
    </Layout>
  );
}

function Metric({ label, value, accent = false }: { label: string; value: string | number; accent?: boolean }) {
  return (
    <div className="rounded-lg border border-white/10 bg-white/5 p-4">
      <div className="text-sm text-slate-400">{label}</div>
      <div className={`mt-2 text-2xl font-bold ${accent ? 'text-amber-300' : 'text-cyan-300'}`}>{value}</div>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/practice" element={<PracticePage />} />
      <Route path="/test" element={<TestPage />} />
      <Route path="/test-history" element={<TestHistoryPage />} />
      <Route path="/wrong" element={<WrongQuestionsPage />} />
      <Route path="/stats" element={<StatsPage />} />
      <Route path="/admin-login" element={<AdminLoginPage />} />
      <Route path="/admin-entry" element={<AdminGate />} />
      <Route path="/admin" element={<AdminPage />} />
    </Routes>
  );
}
