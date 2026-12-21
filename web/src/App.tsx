import { useCallback, useEffect, useState } from 'react';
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
import { UpdateBanner } from './UpdateBanner';
import { ConfirmProvider, useConfirm } from './Confirm';
import { Setup } from './pages/Setup';
import { AccountSheet } from './pages/AccountSheet';
import { PinSheet } from './pages/PinSheet';
import { holdLock, lockOnHide, releaseLock } from './lib/lockHold';
import { useLocal, useLogo } from './data/StoreContext';
import { IS_NATIVE_APP, NATIVE_PUSH } from './data/createStore';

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

/** Telefon uygulaması: Android geri tuşu ve (yönetici için) gün sonu bildirim kaydı */
// Uygulama içi güncelleme (yalnız Android uygulamasında)
// Capacitor başka adrese gidişi telefonun tarayıcısında açar; APK oradan iner
const openExternal = (url: string) => { window.location.href = url; };
const onAppResume = (cb: () => void) => {
  let off: (() => void) | null = null;
  let gone = false;
  import('@capacitor/app').then(({ App: CapApp }) => CapApp.addListener('resume', cb))
    .then((h) => { if (gone) h.remove(); else off = () => { h.remove(); }; }).catch(() => {});
  return () => { gone = true; off?.(); };
};

function BrandMark() {
  const logo = useLogo();
  return logo
    ? <span className="brand-mark brand-logo"><img src={logo} alt="" /></span>
    : <span className="brand-mark"><Icon name="drop" size={18} /></span>;
}

function NativeUpdate() {
  const store = useStore();
  const check = useCallback(async () => {
    if (!store.appVersion) return null;
    const { checkDeviceUpdate } = await import('./lib/appUpdate');
    return checkDeviceUpdate(() => store.appVersion!());
  }, [store]);
  return <UpdateBanner check={check} open={openExternal} onResume={onAppResume} />;
}

function AppBridge() {
  const store = useStore();
  const { user } = useAuth();
  const navigate = useNavigate();
  useEffect(() => {
    if (!IS_NATIVE_APP) return;
    let off: (() => void) | null = null;
    import('@capacitor/app').then(({ App: CapApp }) => CapApp.addListener('backButton', ({ canGoBack }) => {
      if (canGoBack) window.history.back(); else CapApp.exitApp();
    })).then((h) => { off = () => { h.remove(); }; }).catch(() => {});
    return () => off?.();
  }, []);
  useEffect(() => {
    if (!IS_NATIVE_APP || !NATIVE_PUSH || user?.role !== 'admin' || !store.addPushToken) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    const uid = user.uid;
    import('./lib/nativePush').then(async ({ startPush, devicePushApi }) => startPush({
      api: await devicePushApi(), navigate, saveToken: (t) => store.addPushToken!(uid, t),
    })).then((s) => { if (cancelled) s(); else stop = s; }).catch((e) => console.error(e));
    return () => { cancelled = true; stop?.(); };
  }, [store, user?.uid, user?.role, navigate]);
  return null;
}

/** Tablette (Android) bildirim planı, bildirime dokunma, geri tuşu ve arka planda kilit. */
function DeviceBridge() {
  const store = useStore();
  const navigate = useNavigate();
  useEffect(() => {
    if (store.kind !== 'local' || !store.snapshot) return;
    let stop = () => {};
    let cancelled = false;
    import('./lib/native').then(({ startDevice }) => startDevice({
      snapshot: () => store.snapshot!(),
      subscribe: (cb) => store.watchVehicles(() => cb()), // yerel katman her değişimde tüm izleyicileri uyarır
      now: () => store.now(),
      navigate,
      lock: () => store.lock?.(),
    })).then((s) => { if (cancelled) s(); else stop = s; }).catch((e) => console.error(e));
    return () => { cancelled = true; stop(); };
  }, [store, navigate]);
  return null;
}

function Layout() {
  useNotificationClicks();
  const { user, signOut } = useAuth();
  const store = useStore();
  const admin = user?.role === 'admin';
  const ask = useConfirm();
  const [account, setAccount] = useState(false);
  const initials = (user?.name ?? '?').split(' ').map((w) => w[0]).slice(0, 2).join('').toLocaleUpperCase('tr-TR');
  return (
    <div className="app">
      <DeviceBridge />
      <AppBridge />
      <header className="topbar">
        <div className="brand"><BrandMark /><span className="brand-text"><small>Vakıf Katılım</small>Yıkama Takip</span></div>
        <span className="spacer" />
        {store.kind === 'demo' && <span className="badge">DEMO</span>}
        {store.kind === 'local' ? <AdminLock admin={admin} /> : (
          <button className="avatar" title={user?.name} aria-label={`${user?.name} — hesabım`}
            onClick={() => setAccount(true)}>{initials}</button>
        )}
      </header>
      {account && user && (
        <AccountSheet onClose={() => setAccount(false)}
          onSignOut={async () => { if (await ask(`${user.name} olarak giriş yaptınız. Çıkış yapılsın mı?`)) { setAccount(false); await signOut(); } }} />
      )}
      <main className="content"><Outlet /></main>
      <nav className="tabs">
        <NavLink to="/" end><Icon name="check" /><span>Bugün</span></NavLink>
        {(admin || store.kind === 'local') && <NavLink to="/araclar"><Icon name="car" /><span>Araçlar</span></NavLink>}
        {admin && <NavLink to="/raporlar"><Icon name="chart" /><span>Raporlar</span></NavLink>}
        {admin && <NavLink to="/ayarlar"><Icon name="gear" /><span>Ayarlar</span></NavLink>}
      </nav>
    </div>
  );
}

/** Tablet: yönetici kilidi. Uygulama arka plana gidince kendiliğinden kilitlenir. */
function AdminLock({ admin }: { admin: boolean }) {
  const store = useStore();
  const [asking, setAsking] = useState(false);
  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === 'hidden') lockOnHide(store.lock);
      else releaseLock();
    };
    // Dosya seçici açılırken uygulama arka plana geçmiş sayılır: o an kilitlenmesin
    const onClick = (e: MouseEvent) => { if (e.target instanceof HTMLInputElement && e.target.type === 'file') holdLock(); };
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('click', onClick, true);
    return () => { document.removeEventListener('visibilitychange', onVis); document.removeEventListener('click', onClick, true); };
  }, [store]);
  return (
    <>
      {admin
        ? <button className="btn small" onClick={() => store.lock?.()}><Icon name="lock" size={16} /> Kilitle</button>
        : <button className="btn small" aria-label="Yönetici girişi" onClick={() => setAsking(true)}><Icon name="lock" size={16} /> Yönetici</button>}
      {asking && <PinSheet onClose={() => setAsking(false)} />}
    </>
  );
}

/** Tablet ilk açılışta PIN belirlenmeden uygulamaya girilmez. */
function LocalGate({ children }: { children: ReactNode }) {
  const store = useStore();
  useAuth(); // PIN belirlenince yeniden çizilsin
  if (store.kind !== 'local') return <>{children}</>;
  return <><DataProblem />{store.hasPin?.() ? children : <Setup />}</>;
}

/** Veri okunamadı / kaydedilemedi uyarısı (tablet) */
function DataProblem() {
  const local = useLocal();
  if (!local?.problem) return null;
  return <p className="notice danger-notice" role="alert">{local.problem}</p>;
}

/**
 * Yalnız yöneticinin sayfası; yıkayıcı açmaya çalışırsa Bugün'e döner.
 * Tablette (ortak cihaz) araç listesi ve gün detayı kilitliyken de görülebilir.
 */
function AdminOnly({ children, allowTablet }: { children: ReactNode; allowTablet?: boolean }) {
  const { user } = useAuth();
  const store = useStore();
  if (user?.role === 'admin' || (allowTablet && store.kind === 'local')) return <>{children}</>;
  return <Navigate to="/" replace />;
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
          {IS_NATIVE_APP && <NativeUpdate />}
          <Routes>
            <Route path="/giris" element={<Login />} />
            <Route element={<RequireRole><LocalGate><Layout /></LocalGate></RequireRole>}>
              <Route index element={<Today />} />
              <Route path="araclar" element={<AdminOnly allowTablet><Vehicles /></AdminOnly>} />
              <Route path="gun/:date" element={<AdminOnly allowTablet><DayDetail /></AdminOnly>} />
              <Route path="raporlar" element={<AdminOnly><Reports /></AdminOnly>} />
              <Route path="ayarlar" element={<AdminOnly><Settings /></AdminOnly>} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Router>
        </ConfirmProvider>
      </AuthProvider>
    </StoreProvider>
  );
}
