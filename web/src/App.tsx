import { useEffect } from 'react';
import { BrowserRouter, MemoryRouter, Navigate, NavLink, Outlet, Route, Routes, useNavigate } from 'react-router-dom';
import type { ReactNode } from 'react';
import { IS_EMBED } from './lib/embed';
import { AuthProvider, useAuth } from './auth/AuthProvider';
import { RequireRole } from './auth/RequireRole';
import { StoreProvider, useStore } from './data/StoreContext';
import type { DataStore } from './data/store';
import { Login } from './pages/Login';
import { Today } from './pages/Today';
import { Vehicles } from './pages/Vehicles';
import { Reports } from './pages/Reports';
import { Settings } from './pages/Settings';
import { DayDetail } from './pages/DayDetail';
import { Icon } from './Icon';
import { ConfirmProvider } from './Confirm';

function useNotificationClicks() {
  const navigate = useNavigate();
  useEffect(() => {
    const sw = navigator.serviceWorker;
    if (!sw) return;
    const on = (e: MessageEvent) => {
      if (e.data?.type === 'open-url' && typeof e.data.path === 'string' && e.data.path.startsWith('/')) navigate(e.data.path);
    };
    sw.addEventListener('message', on);
    return () => sw.removeEventListener('message', on);
  }, [navigate]);
}

function Layout() {
  useNotificationClicks();
  const { user, signOut } = useAuth();
  const store = useStore();
  const admin = user?.role === 'admin';
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand"><Icon name="drop" /> Yıkama Takip</div>
        <div className="who">
          {store.kind === 'demo' && <span className="badge">DEMO</span>}
          <span>{user?.name}</span>
          <button className="link" onClick={() => signOut()}>Çıkış</button>
        </div>
      </header>
      <main className="content"><Outlet /></main>
      <nav className="tabs">
        <NavLink to="/" end><Icon name="check" /><span>Bugün</span></NavLink>
        <NavLink to="/araclar"><Icon name="car" /><span>Araçlar</span></NavLink>
        {admin && <NavLink to="/raporlar"><Icon name="chart" /><span>Raporlar</span></NavLink>}
        {admin && <NavLink to="/ayarlar"><Icon name="gear" /><span>Ayarlar</span></NavLink>}
      </nav>
    </div>
  );
}

function Router({ children }: { children: ReactNode }) {
  if (IS_EMBED) return <MemoryRouter>{children}</MemoryRouter>;
  return <BrowserRouter basename={import.meta.env.BASE_URL.replace(/\/$/, '')}>{children}</BrowserRouter>;
}

export function App({ store }: { store: DataStore }) {
  return (
    <StoreProvider store={store}>
      <AuthProvider>
        <ConfirmProvider>
        <Router>
          <Routes>
            <Route path="/giris" element={<Login />} />
            <Route element={<RequireRole><Layout /></RequireRole>}>
              <Route index element={<Today />} />
              <Route path="araclar" element={<Vehicles />} />
              <Route path="gun/:date" element={<DayDetail />} />
              <Route path="raporlar" element={<RequireRole role="admin"><Reports /></RequireRole>} />
              <Route path="ayarlar" element={<RequireRole role="admin"><Settings /></RequireRole>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
        </ConfirmProvider>
      </AuthProvider>
    </StoreProvider>
  );
}
