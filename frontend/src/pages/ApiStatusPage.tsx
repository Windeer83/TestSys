import { Link } from 'react-router-dom';

export default function ApiStatusPage() {
  return (
    <div className="min-h-screen bg-slate-950 text-white grid place-items-center px-4">
      <div className="w-full max-w-xl rounded-3xl border border-white/10 bg-white/5 p-8">
        <div className="text-sm text-slate-400">API ??</div>
        <h1 className="mt-2 text-3xl font-bold">??????</h1>
        <div className="mt-4 space-y-3 text-slate-300 leading-7">
          <p>????? <code className="rounded bg-slate-900 px-2 py-1">http://localhost:3000/api</code> ?? <code className="rounded bg-slate-900 px-2 py-1">Cannot GET /api</code>???????????????????????? <code className="rounded bg-slate-900 px-2 py-1">/api</code> ??????????? <code className="rounded bg-slate-900 px-2 py-1">/api</code> ??????</p>
          <p>??????? <code className="rounded bg-slate-900 px-2 py-1">GET /api</code>??????? JSON???????? API ?????</p>
        </div>
        <div className="mt-6 flex gap-3">
          <Link to="/" className="rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm hover:bg-white/10">????</Link>
        </div>
      </div>
    </div>
  );
}
