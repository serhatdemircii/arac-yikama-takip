import { useState, type FormEvent } from 'react';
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
  if (user) return <Navigate to="/" replace />;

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
      </div>
    </div>
  );
}
