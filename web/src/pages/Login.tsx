import { useEffect, useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthProvider';
import { useStore } from '../data/StoreContext';
import { Icon } from '../Icon';

export function Login() {
  const store = useStore();
  const { user } = useAuth();
  const [email, setEmail] = useState('');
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
    try { await store.signIn(as ?? email, password); }
    catch { setError('E-posta veya şifre hatalı.'); }
    finally { setBusy(false); }
  }

  return (
    <div className="login">
      <div className="login-card">
        <div className="login-logo"><Icon name="drop" size={36} /></div>
        <h1>Araç Yıkama Takip</h1>
        {store.kind === 'demo' ? (
          <>
            <p className="muted" style={{ margin: '0 0 18px' }}>Bu bir demodur. 100 örnek araç ve geçmiş 9 haftalık kayıtlarla gelir; veriler yalnızca bu tarayıcıda tutulur.</p>
            <button className="btn primary block big" disabled={busy} onClick={() => go(undefined, 'yetkili')}>Yetkili olarak gir</button>
            <button className="btn block big" disabled={busy} onClick={() => go(undefined, 'personel')}>Personel olarak gir</button>
          </>
        ) : (
          <form onSubmit={go}>
            <label>E-posta<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
            <label>Şifre<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
            {error && <p className="error">{error}</p>}
            <button className="btn primary block" disabled={busy}>Giriş yap</button>
          </form>
        )}
        {canSetup && (
          <button className="btn block" style={{ marginTop: 12 }} onClick={() => setSetup(true)}>İlk kurulum: yönetici hesabı oluştur</button>
        )}
      </div>
    </div>
  );
}

/** Uygulamanın ilk kurulumu: işletme sahibi kendi yönetici hesabını açar (yalnız hiç yönetici yokken) */
function FirstAdmin({ onCancel }: { onCancel: () => void }) {
  const store = useStore();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [password2, setPassword2] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 6) return setError('Şifre en az 6 karakter olmalı.');
    if (password !== password2) return setError('Şifreler aynı değil.');
    setBusy(true); setError('');
    try { await store.createFirstAdmin!({ name: name.trim(), email: email.trim(), password }); }
    catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <div className="login">
      <div className="login-card">
        <div className="login-logo"><Icon name="drop" size={36} /></div>
        <h1>İlk kurulum</h1>
        <p className="muted" style={{ margin: '0 0 14px' }}>Yönetici hesabınızı oluşturun. Personel hesaplarını sonra Ayarlar'dan açarsınız.</p>
        <form onSubmit={submit}>
          <label>Adınız<input value={name} onChange={(e) => setName(e.target.value)} required /></label>
          <label>E-posta<input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></label>
          <label>Şifre<input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></label>
          <label>Şifre tekrar<input type="password" autoComplete="new-password" value={password2} onChange={(e) => setPassword2(e.target.value)} required /></label>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn primary block" disabled={busy}>Kurulumu tamamla</button>
        </form>
        <button className="btn block" style={{ marginTop: 10 }} onClick={onCancel}>Vazgeç</button>
      </div>
    </div>
  );
}
