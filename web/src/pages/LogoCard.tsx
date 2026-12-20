import { useState } from 'react';
import { useAuth } from '../auth/AuthProvider';
import { useLogo, useStore } from '../data/StoreContext';
import { shrinkImage } from '../lib/logoImage';

/** Ayarlar: kurum logosu (giriş ekranında ve üst başlıkta görünür). Yalnız yönetici. */
export function LogoCard() {
  const store = useStore();
  const { user } = useAuth();
  const logo = useLogo();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (!store.saveLogo || user?.role !== 'admin') return null;

  async function pick(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError('');
    try { await store.saveLogo!(await shrinkImage(file)); }
    catch (e) { setError((e as Error).message || 'Logo yüklenemedi.'); }
    finally { setBusy(false); }
  }
  async function remove() {
    if (!window.confirm('Kurum logosu kaldırılsın mı?')) return;
    try { await store.saveLogo!(null); } catch { setError('Logo kaldırılamadı.'); }
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Kurum logosu</h2>
      <p className="muted" style={{ marginTop: 0 }}>Giriş ekranında ve üst başlıkta görünür. Herkesin telefonunda kendiliğinden değişir.</p>
      {logo && <div className="logo-preview"><img src={logo} alt="Kurum logosu" /></div>}
      <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
        <label className="btn small primary" style={{ margin: 0 }}>
          {busy ? 'Yükleniyor…' : logo ? 'Logoyu değiştir' : 'Logo yükle'}
          <input type="file" accept="image/png,image/jpeg,image/webp" aria-label="Logo seç" style={{ display: 'none' }} disabled={busy}
            onChange={(e) => { pick(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {logo && <button className="btn small" onClick={remove}>Logoyu kaldır</button>}
      </div>
      {error && <p className="error">{error}</p>}
    </div>
  );
}
