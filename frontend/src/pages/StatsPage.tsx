import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';

export default function StatsPage() {
  const [summary, setSummary] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/statistics/summary').then((res) => setSummary(res.data)).catch((err) => {
      console.error('学习统计加载失败', err);
      setError('学习统计加载失败，请检查后端和数据库连接');
    }).finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <div className="text-sm text-slate-400">学习统计</div>
            <h2 className="text-3xl font-bold">查看学习进度</h2>
          </div>
          <Link to="/" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">
            返回首页
          </Link>
        </div>

        {error && <div className="mb-4 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}

        {loading ? <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-center text-slate-300">加载中...</div> : (
          <div className="grid gap-4 md:grid-cols-4">
            {[
              ['答题次数', String(summary?.answerCount ?? 0)],
              ['错题数量', String(summary?.wrongCount ?? 0)],
              ['最近一场正确数', String(summary?.correctCount ?? 0)],
              ['正确率', `${Math.round((summary?.accuracy ?? 0) * 100)}%`],
            ].map(([title, value]) => (
              <div key={title} className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <div className="text-sm text-slate-400">{title}</div>
                <div className="mt-2 text-3xl font-bold">{value}</div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
