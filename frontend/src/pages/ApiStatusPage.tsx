import { Link } from 'react-router-dom';

export default function ApiStatusPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white grid place-items-center px-4">
      <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8">
        <div className="text-sm text-slate-400">API 检查</div>
        <h1 className="mt-2 text-3xl font-bold">后端连接状态</h1>
        <div className="mt-4 space-y-3 text-slate-300 leading-7">
          <p>如果你访问 <code className="rounded bg-slate-900 px-2 py-1">http://localhost:3000/api</code> 显示 <code className="rounded bg-slate-900 px-2 py-1">Cannot GET /api</code>，这在你当前后端配置下是正常的，因为后端只注册了 <code className="rounded bg-slate-900 px-2 py-1">/api</code> 下的子路由，没有单独给 <code className="rounded bg-slate-900 px-2 py-1">/api</code> 做页面响应。</p>
          <p>现在我已经补了 <code className="rounded bg-slate-900 px-2 py-1">GET /api</code>，它会返回一个 JSON，便于你直接检查 API 是否在线。</p>
        </div>
        <div className="mt-6 flex gap-3">
          <Link to="/" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">返回首页</Link>
        </div>
      </div>
    </div>
  );
}
