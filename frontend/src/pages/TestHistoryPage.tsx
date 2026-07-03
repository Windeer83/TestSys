import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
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
        console.error('测试历史加载失败', err);
        setError('测试历史加载失败，请检查后端和数据库连接');
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="mb-6 flex items-center justify-between gap-4">
          <div>
            <div className="text-sm text-slate-400">测试历史</div>
            <h2 className="text-3xl font-bold">查看每次测试成绩</h2>
          </div>
          <div className="flex gap-3">
            <Link to="/test" className="rounded-xl bg-indigo-500 px-4 py-2 text-sm font-medium hover:bg-indigo-400">去测试</Link>
            <Link to="/" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">返回首页</Link>
          </div>
        </div>

        {error && <div className="mb-6 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-rose-200">{error}</div>}

        {loading ? (
          <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-center text-slate-300">加载中...</div>
        ) : sessions.length === 0 ? (
          <div className="rounded-3xl border border-white/10 bg-white/5 p-8 text-center text-slate-300">暂无测试记录，先去做一次 100 题测试吧。</div>
        ) : (
          <div className="space-y-4">
            {sessions.map((session) => (
              <div key={session.id} className="rounded-3xl border border-white/10 bg-white/5 p-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                  <Metric label="总题数" value={session.totalCount} />
                  <Metric label="正确数" value={session.correctCount} />
                  <Metric label="错误数" value={session.wrongCount} />
                  <Metric label="得分" value={`${session.score} 分`} />
                  <Metric label="正确率" value={`${(session.accuracy * 100).toFixed(2)}%`} />
                </div>
                <div className="mt-4 text-sm text-slate-400">
                  开始时间：{new Date(session.startedAt).toLocaleString()} · 结束时间：{session.endedAt ? new Date(session.endedAt).toLocaleString() : '未结束'}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/60 p-4">
      <div className="text-sm text-slate-400">{label}</div>
      <div className="mt-2 text-xl font-bold text-cyan-300">{value}</div>
    </div>
  );
}
