import { useState, type FormEvent } from 'react';
import { formatPhone } from '@ayt/shared';
import { useAuth } from '../auth/AuthProvider';
import { useStore } from '../data/StoreContext';
import { Modal } from '../Modal';

const ROLE: Record<string, string> = { admin: 'Yetkili', staff: 'Personel' };

/** Sağ üstteki baş harflere basınca: kim olarak girildiği, şifre değiştirme ve çıkış */
export function AccountSheet({ onClose, onSignOut }: { onClose: () => void; onSignOut: () => void }) {
  const { user } = useAuth();
  const store = useStore();
  const [changing, setChanging] = useState(false);
  const [done, setDone] = useState(false);
  if (!user) return null;
  return (
    <Modal title="Hesabım" onClose={onClose}>
      <div className="account-head">
        <b>{user.name}</b>
        <div className="muted">{user.phone ? formatPhone(user.phone) : user.email ?? ''} · {ROLE[user.role] ?? user.role}</div>
      </div>
      {done && <p className="ok-notice" role="status">Şifreniz değiştirildi.</p>}
      {store.changePassword && !changing && (
        <button className="btn block" style={{ marginTop: 12 }} onClick={() => { setChanging(true); setDone(false); }}>Şifremi değiştir</button>
      )}
      {changing && <PasswordForm onDone={() => { setChanging(false); setDone(true); }} />}
      <button className="btn danger block" style={{ marginTop: 12 }} onClick={onSignOut}>Çıkış yap</button>
    </Modal>
  );
}

function PasswordForm({ onDone }: { onDone: () => void }) {
  const store = useStore();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!current) return setError('Mevcut şifrenizi yazın.');
    if (next.length < 6) return setError('Yeni şifre en az 6 karakter olmalı.');
    if (next !== again) return setError('Yeni şifreler aynı değil.');
    setBusy(true);
    try { await store.changePassword!(current, next); onDone(); }
    catch (err) { setError((err as Error).message || 'Şifre değiştirilemedi.'); }
    finally { setBusy(false); }
  }
  const onChange = (set: (v: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => { set(e.target.value); setError(''); };
  return (
    <form onSubmit={submit} style={{ marginTop: 8 }}>
      <label>Mevcut şifre<input type="password" autoComplete="current-password" value={current} onChange={onChange(setCurrent)} /></label>
      <label>Yeni şifre<input type="password" autoComplete="new-password" value={next} onChange={onChange(setNext)} /></label>
      <label>Yeni şifre (tekrar)<input type="password" autoComplete="new-password" value={again} onChange={onChange(setAgain)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block" disabled={busy}>Şifreyi kaydet</button>
    </form>
  );
}
