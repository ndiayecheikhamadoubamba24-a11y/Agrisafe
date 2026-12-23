import { lazy, Suspense, useState } from 'react';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { send, session, type Session } from './api';
import { FilterBar, useOptions } from './filters';
import { ROLES } from './fr';
import { Login } from './Login';

// Chaque page se charge à la demande : la première ouverture reste légère sur un réseau lent.
const Overview = lazy(() => import('./pages/Overview'));
const RiskMap = lazy(() => import('./pages/RiskMap'));
const Chemicals = lazy(() => import('./pages/Chemicals'));
const Health = lazy(() => import('./pages/Health'));
const Training = lazy(() => import('./pages/Training'));
const Alerts = lazy(() => import('./pages/Alerts'));
const Exports = lazy(() => import('./pages/Exports'));
const Admin = lazy(() => import('./pages/Admin'));

const LINKS = [
  ['/', 'Vue d\'ensemble'], ['/carte', 'Carte'], ['/chimique', 'Risques chimiques'], ['/sante', 'Symptômes et incidents'],
  ['/formation', 'Formation'], ['/alertes', 'Alertes chaleur'], ['/exports', 'Exports'],
] as const;
const NO_FILTERS = ['/alertes', '/administration'];

export function App() {
  const [user, setUser] = useState<Session | null>(session.get);
  if (!user) return <Login onLogin={(s) => { session.set(s); setUser(s); }} />;
  return <Shell user={user} />;
}

function Shell({ user }: { user: Session }) {
  const { pathname, search } = useLocation();
  const minimum = useOptions().data?.minimum ?? 5;
  const logout = async () => {
    await send('POST', 'auth/logout', {}).catch(() => null);
    session.clear();
    window.location.assign('/');
  };
  const link = ({ isActive }: { isActive: boolean }) =>
    `shrink-0 rounded-md px-3 py-2.5 ${isActive ? 'bg-white font-semibold text-forest' : 'text-white/90 hover:bg-white/10'}`;

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[250px_minmax(0,1fr)]">
      <aside className="flex flex-col bg-forest p-4 text-white lg:sticky lg:top-0 lg:h-screen">
        <div className="mb-4 flex items-center gap-3 px-2 lg:mb-8">
          <img src="/logo.svg" alt="" className="size-10 rounded-lg bg-white p-1" />
          <div><div className="text-xl font-bold">AgriSafe</div><div className="text-sm text-white/75">{ROLES[user.role]}</div></div>
          <button type="button" onClick={logout} className="ml-auto h-11 cursor-pointer px-2 underline lg:hidden">Quitter</button>
        </div>
        <nav aria-label="Pages" className="flex gap-1 overflow-x-auto lg:flex-col">
          {LINKS.map(([to, label]) => <NavLink key={to} to={{ pathname: to, search }} end className={link}>{label}</NavLink>)}
          {user.role === 'admin' && <NavLink to="/administration" className={link}>Administration</NavLink>}
        </nav>
        <button type="button" onClick={logout} className="mt-auto hidden h-11 cursor-pointer px-3 text-left text-white/90 underline lg:block">Se déconnecter</button>
      </aside>
      <main className="min-w-0 px-4 py-6 sm:px-8 lg:px-10">
        <div className="mx-auto max-w-[1180px]">
          {!NO_FILTERS.includes(pathname) && <FilterBar />}
          <Suspense fallback={<p className="py-10 text-muted">Chargement…</p>}>
            <Routes>
              <Route path="/" element={<Overview />} />
              <Route path="/carte" element={<RiskMap />} />
              <Route path="/chimique" element={<Chemicals />} />
              <Route path="/sante" element={<Health />} />
              <Route path="/formation" element={<Training />} />
              <Route path="/alertes" element={<Alerts admin={user.role === 'admin'} />} />
              <Route path="/exports" element={<Exports />} />
              {user.role === 'admin' && <Route path="/administration" element={<Admin />} />}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          <footer className="mt-12 border-t border-line pt-4 text-sm text-muted">
            Données anonymisées : un chiffre n'apparaît que s'il concerne au moins {minimum} personnes. AgriSafe est un outil de prévention, pas un avis médical.
          </footer>
        </div>
      </main>
    </div>
  );
}
