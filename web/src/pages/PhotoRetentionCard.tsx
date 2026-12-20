import { useEffect, useState, type FormEvent } from 'react';
import { useSettings, useStore } from '../data/StoreContext';

export const DEFAULT_PHOTO_RETENTION_DAYS = 90;

/** Ayarlar: yıkama fotoğraflarının saklama süresi (sonra kendiliğinden silinir) */
export function PhotoRetentionCard() {
  const store = useStore();
  const settings = useSettings();
  const [days, setDays] = useState(String(DEFAULT_PHOTO_RETENTION_DAYS));
  const [msg, setMsg] = useState('');
  useEffect(() => { if (settings) setDays(String(settings.photoRetentionDays ?? DEFAULT_PHOTO_RETENTION_DAYS)); }, [settings]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const n = /^\d{1,3}$/.test(days.trim()) ? Number(days.trim()) : NaN;
    if (!(n >= 7 && n <= 365)) return setMsg('7 ile 365 gün arasında olmalı.');
    await store.saveSettings({ photoRetentionDays: n });
    setMsg('Kaydedildi.');
  }

  return (
    <form className="card" onSubmit={save}>
      <h2 style={{ marginTop: 0 }}>Yıkama fotoğrafları</h2>
      <p className="muted">Her yıkamada yıkanmış aracın fotoğrafı çekilir; yalnız yönetici görür. Süresi dolan fotoğraflar kendiliğinden silinir.</p>
      <label>Fotoğraflar kaç gün saklansın<input inputMode="numeric" value={days} onChange={(e) => { setDays(e.target.value); setMsg(''); }} /></label>
      {msg && <p className={msg === 'Kaydedildi.' ? 'muted' : 'error'} role="status">{msg}</p>}
      <button className="btn primary block">Saklama süresini kaydet</button>
    </form>
  );
}
