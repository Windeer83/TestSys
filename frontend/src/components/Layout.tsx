import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink } from 'react-router-dom';
import { getAnonymousUserId } from '../utils/anonymousUser';
import { clearSession, getCurrentUser, type CurrentUser } from '../utils/auth';

const navItems = [
  { to: '/practice', label: '??' },
  { to: '/test', label: '??' },
  { to: '/wrong', label: '??' },
  { to: '/test-history', label: '??' },
  { to: '/admin-entry', label: '??' },
];

export default function Layout({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<CurrentUser | null>(() => getCurrentUser());
  const userId = user?.id ?? getAnonymousUserId();

  useEffect(() => {
    const sync = () => setUser(getCurrentUser());
    window.addEventListener('user-session-change', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('user-session-change', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <header className="sticky top-0 z-20 border-b border-white/10 bg-slate-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <Link to="/" className="flex items-center gap-3">
              <div className="grid h-10 w-10 place-items-center rounded-lg bg-cyan-500/15 text-cyan-200 ring-1 ring-cyan-400/30">?</div>
              <div>
                <div className="font-semibold">??????</div>
                <div className="text-xs text-slate-400">?? ? ?? ? ????</div>
              </div>
            </Link>

            <nav className="flex flex-wrap gap-2">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-cyan-500 text-slate-950' : 'bg-white/5 text-slate-300 hover:bg-white/10'}`
                  }
                >
                  {item.label}
                </NavLink>
              ))}
            </nav>

            <div className="flex flex-wrap items-center gap-2 text-sm">
              <div className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-slate-300">
                {user ? `???${user.displayName ?? user.username}` : `???${userId.slice(0, 12)}...`}
              </div>
              {user ? (
                <button
                  onClick={clearSession}
                  className="rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-slate-300 hover:bg-white/10"
                >
                  ??
                </button>
              ) : (
                <Link to="/login" className="rounded-lg bg-cyan-500 px-3 py-2 font-medium text-slate-950 hover:bg-cyan-400">
                  ??
                </Link>
              )}
            </div>
          </div>
        </div>
      </header>
      <main>{children}</main>
    </div>
  );
}
