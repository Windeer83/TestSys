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
    { to: '/practice', title: '开始练习', desc: '按题量、题型、知识点或错题专项刷题。' },
    { to: '/test', title: '模拟测试', desc: '配置题量和题型比例，提交后查看测试结果。' },
    { to: '/wrong', title: '错题复习', desc: '按未掌握、复习中、已掌握管理错题。' },
    { to: '/test-history', title: '测试历史', desc: '回看每次测试的分数和正确率。' },
    { to: '/admin-entry', title: '题库管理', desc: '导入、筛选、编辑和导出题库。' },
  ];

  return (
    <Layout>
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <div className="space-y-6">
            <div>
              <div className="text-sm text-cyan-300">电力交易刷题工具</div>
              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-5xl">把题刷清楚，把错题复习掉</h1>
              <p className="mt-4 max-w-2xl text-base leading-7 text-slate-300">
                支持账号登录、跨设备同步学习记录、专项练习、模拟测试和错题复习。未登录也可以继续匿名刷题。
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/practice" className="rounded-lg bg-cyan-500 px-5 py-3 font-medium text-slate-950 hover:bg-cyan-400">
                立即练习
              </Link>
              <Link to={user ? '/wrong' : '/login'} className="rounded-lg border border-white/10 bg-white/5 px-5 py-3 font-medium hover:bg-white/10">
                {user ? '查看错题' : '登录账号'}
              </Link>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <Metric label="累计答题" value={summary?.answerCount ?? 0} />
              <Metric label="错题数量" value={summary?.wrongCount ?? 0} />
              <Metric label="待复习" value={summary?.dueWrongCount ?? 0} accent />
            </div>
          </div>

          <div className="rounded-lg border border-white/10 bg-white/5 p-5">
            <div className="text-sm text-slate-400">当前身份</div>
            <div className="mt-2 break-all font-mono text-sm text-cyan-200">{userId}</div>
            <div className="mt-4 text-sm leading-6 text-slate-300">
              {user ? '你已登录，换设备登录同一账号后会读取同一份练习、测试和错题记录。' : '当前是匿名模式。注册账号会把这个设备上的记录挂到账号下。'}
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
