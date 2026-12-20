import { useEffect, useId, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useLogo, useStore } from '../data/StoreContext';
import { Icon } from '../Icon';

/** Giriş ve ilk kurulum ekranlarının ortak çerçevesi: üstte köpüklü mavi karşılama, altta kart */
function LoginShell({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  const logo = useLogo();
  return (
    <div className="login">
      <header className="login-hero">
        <div className="bubbles" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <span key={i} />)}</div>
        {logo ? <img className="login-logo-img" src={logo} alt="Kurum logosu" /> : <><WashArt /><div className="login-org">Vakıf Katılım</div></>}
        <h1>{title}</h1>
        <p>{subtitle}</p>
        <svg className="login-wave" viewBox="0 0 400 40" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 22 C 60 2, 120 40, 200 20 S 340 4, 400 18 V40 H0 Z" />
        </svg>
      </header>
      <main className="login-card">{children}</main>
      <p className="login-foot">Şifrenizi unuttuysanız yöneticinize başvurun.</p>
    </div>
  );
}

/** Köpük içinde araba ve su damlası */
function WashArt() {
  return (
    <svg className="login-art" viewBox="0 0 160 112" aria-hidden="true">
      <circle cx="30" cy="70" r="16" className="foam" />
      <circle cx="52" cy="58" r="20" className="foam" />
      <circle cx="132" cy="66" r="18" className="foam" />
      <circle cx="112" cy="54" r="14" className="foam" />
      <path className="car" d="M22 82 L34 60 Q38 52 48 52 H108 Q118 52 124 60 L138 82 Q144 84 144 90 V96 Q144 100 140 100 H20 Q16 100 16 96 V90 Q16 84 22 82 Z" />
      <path className="glass" d="M44 62 Q47 58 52 58 H76 V78 H36 Z M84 58 H104 Q110 58 114 62 L122 78 H84 Z" />
      <circle cx="44" cy="100" r="10" className="tire" /><circle cx="116" cy="100" r="10" className="tire" />
      <circle cx="44" cy="100" r="4" className="hub" /><circle cx="116" cy="100" r="4" className="hub" />
      <path className="drop" d="M80 4 C 80 4 66 22 66 31 A 14 14 0 0 0 94 31 C 94 22 80 4 80 4 Z" />
      <path className="shine" d="M74 28 Q74 22 78 18" />
      <circle cx="140" cy="30" r="4" className="foam" /><circle cx="22" cy="38" r="3" className="foam" /><circle cx="150" cy="46" r="2.5" className="foam" />
    </svg>
  );
}

function PasswordInput({ label, value, onChange, autoComplete }: { label: string; value: string; onChange: (v: string) => void; autoComplete: string }) {
  const [show, setShow] = useState(false);
  const id = useId();
  return (
    <div className="field">
      <label htmlFor={id}>{label}</label>
      <span className="field-with-btn">
        <input id={id} type={show ? 'text' : 'password'} autoComplete={autoComplete} value={value} onChange={(e) => onChange(e.target.value)} required />
        <button type="button" className="field-btn" onClick={() => setShow(!show)}>{show ? 'Gizle' : 'Göster'}</button>
      </span>
    </div>
  );
}

export function Login() {
  const store = useStore();
  const { user } = useAuth();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [canSetup, setCanSetup] = useState(false);
  const [setup, setSetup] = useState(false);
  useEffect(() => {
    let live = true;
    store.hasAdmin?.().then((has) => { if (live) setCanSetup(!has); }).catch(() => {});
    return () => { live = false; };
  }, [store]);
  if (user) return <Navigate to="/" replace />;
  if (setup) return <FirstAdmin onCancel={() => setSetup(false)} />;

  async function go(e?: FormEvent, as?: string) {
    e?.preventDefault();
    setBusy(true); setError('');
    try { await store.signIn(as ?? login, password); }
    catch (err) { setError((err as Error).message || 'Telefon numarası veya şifre hatalı.'); }
    finally { setBusy(false); }
  }

  return (
    <LoginShell title="Yıkama Takip" subtitle="Her araç, her gün tertemiz kayıt">
      {store.kind === 'demo' ? (
        <>
          <p className="muted" style={{ margin: '0 0 18px' }}>Bu bir demodur. 100 örnek araç ve geçmiş 9 haftalık kayıtlarla gelir; veriler yalnızca bu tarayıcıda tutulur.</p>
          <button className="btn primary block big" disabled={busy} onClick={() => go(undefined, 'yetkili')}>Yetkili olarak gir</button>
          <button className="btn block big" disabled={busy} onClick={() => go(undefined, 'personel')}>Personel olarak gir</button>
        </>
      ) : (
        <form onSubmit={go}>
          <h2 className="login-title">Hoş geldiniz</h2>
          <label>Telefon numarası
            <span className="field-with-icon">
              <Icon name="phone" size={18} />
              <input type="text" inputMode="tel" autoComplete="username" placeholder="05xx xxx xx xx" value={login} onChange={(e) => setLogin(e.target.value)} required />
            </span>
          </label>
          <PasswordInput label="Şifre" value={password} onChange={setPassword} autoComplete="current-password" />
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary block big" disabled={busy}>Giriş yap</button>
        </form>
      )}
      {canSetup && (
        <button className="btn block" style={{ marginTop: 12 }} onClick={() => setSetup(true)}>İlk kurulum: yönetici hesabı oluştur</button>
      )}
    </LoginShell>
  );
}

/** Uygulamanın ilk kurulumu: işletme sahibi kendi yönetici hesabını açar (yalnız hiç yönetici yokken) */
function FirstAdmin({ onCancel }: { onCancel: () => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) return setError('Şifre en az 6 karakter olmalı.');
    if (password !== password2) return setError('Şifreler aynı değil.');
    setBusy(true); setError('');
    try { await store.createFirstAdmin!({ name: name.trim(), login: login.trim(), password }); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <LoginShell title="İlk kurulum" subtitle="Yönetici hesabınızı oluşturun">
      <p className="muted" style={{ margin: '0 0 14px' }}>Personel hesaplarını sonra Ayarlar'dan açarsınız.</p>
      <form onSubmit={submit}>
        <label>Adınız<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
        <label>Telefon numarası<input type="text" inputMode="tel" autoComplete="username" placeholder="05xx xxx xx xx" value={login} onChange={(e) => setLogin(e.target.value)} required /></label>
        <label>Şifre<input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
        <label>Şifre tekrar<input type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block" disabled={busy}>Kurulumu tamamla</button>
      </form>
      <button className="btn block" style={{ marginTop: 10 }} onClick={onCancel}>Vazgeç</button>
    </LoginShell>
  );
}
