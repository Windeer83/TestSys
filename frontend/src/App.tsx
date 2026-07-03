import { Link, Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import { getAnonymousUserId } from './utils/anonymousUser';
import PracticePage from './pages/PracticePage';
import WrongQuestionsPage from './pages/WrongQuestionsPage';
import StatsPage from './pages/StatsPage';
import AdminPage from './pages/AdminPage';
import AdminLoginPage from './pages/AdminLoginPage';
import AdminGate from './pages/AdminGate';
import TestPage from './pages/TestPage';
import TestHistoryPage from './pages/TestHistoryPage';

function Home() {
  const userId = getAnonymousUserId();
  const cards = [
    { to: '/practice', title: '开始刷题', desc: '进入练习模式，立即答题并查看结果。' },
    { to: '/test', title: '100题测试', desc: '从题库随机抽取 100 题进行正式测试并记录成绩。' },
    { to: '/test-history', title: '测试历史', desc: '查看每一次正式测试的成绩记录。' },
    { to: '/wrong', title: '错题本', desc: '查看你答错过的题目与掌握情况。' },
    { to: '/stats', title: '学习统计', desc: '查看答题量、错题量与学习进度。' },
    { to: '/admin-entry', title: '题库管理', desc: '点击后先进入管理员登录，再访问题库管理。' },
  ];

  return (
    <Layout>
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
          <div className="space-y-6">
            <div className="inline-flex rounded-full border border-indigo-400/20 bg-indigo-500/10 px-4 py-1 text-sm text-indigo-200">
              匿名刷题 · 即开即用
            </div>
            <h1 className="max-w-2xl text-4xl font-bold tracking-tight sm:text-5xl">
              一个更适合专注练习的
              <span className="bg-gradient-to-r from-indigo-400 to-cyan-300 bg-clip-text text-transparent"> 在线刷题系统</span>
            </h1>
            <p className="max-w-2xl text-base leading-7 text-slate-300 sm:text-lg">
              支持匿名登录、刷题练习、错题收集、学习统计和题库管理，后续还会继续完善题库导入导出和 Sealos 部署能力。
            </p>
            <div className="flex flex-wrap gap-3">
              <Link to="/practice" className="rounded-2xl bg-indigo-500 px-6 py-3 font-medium text-white shadow-lg shadow-indigo-500/25 hover:bg-indigo-400">
                立即开始
              </Link>
              <Link to="/admin" className="rounded-2xl border border-white/10 bg-white/5 px-6 py-3 font-medium text-white hover:bg-white/10">
                题库管理
              </Link>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 text-sm text-slate-300">
              当前匿名身份：<span className="font-mono text-cyan-300">{userId}</span>
            </div>
          </div>

          <div className="rounded-3xl border border-white/10 bg-white/5 p-4 shadow-2xl shadow-indigo-950/30 backdrop-blur-xl">
            <div className="grid gap-4 sm:grid-cols-2">
              {cards.map((card) => (
                <Link key={card.to} to={card.to} className="group rounded-2xl border border-white/10 bg-slate-950/50 p-5 transition hover:-translate-y-1 hover:border-indigo-400/30 hover:bg-slate-900/70">
                  <div className="mb-3 text-lg font-semibold group-hover:text-indigo-300">{card.title}</div>
                  <div className="text-sm leading-6 text-slate-400">{card.desc}</div>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8">
        <div className="grid gap-4 md:grid-cols-4">
          {[
            ['匿名练习', '不需要账号，打开即可开始学习。'],
            ['智能错题', '错题自动沉淀，方便回顾巩固。'],
            ['学习统计', '用数据看见自己的提升过程。'],
            ['题库管理', '支持题目增删改查和导入导出。'],
          ].map(([title, desc]) => (
            <div key={title} className="rounded-3xl border border-white/10 bg-slate-950/60 p-6">
              <div className="mb-2 text-lg font-semibold">{title}</div>
              <div className="text-sm leading-6 text-slate-400">{desc}</div>
            </div>
          ))}
        </div>
      </section>
    </Layout>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Home />} />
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
