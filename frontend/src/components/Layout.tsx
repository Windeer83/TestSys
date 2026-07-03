import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { getAnonymousUserId } from '../utils/anonymousUser';

export default function Layout({ children }: { children: ReactNode }) {
  const userId = getAnonymousUserId();

  return (
    <div className="min-h-screen bg-[radial-gradient(circle_at_top,_rgba(99,102,241,0.18),_transparent_30%),linear-gradient(180deg,#020617_0%,#020817_100%)] text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-3">
            <div className="grid h-10 w-10 place-items-center rounded-2xl bg-indigo-500/20 ring-1 ring-indigo-400/30">题</div>
            <div>
              <div className="font-semibold">在线刷题系统</div>
              <div className="text-xs text-slate-400">匿名练习 · 错题本 · 统计</div>
            </div>
          </Link>
          <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-slate-300">
            {userId.slice(0, 18)}...
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
