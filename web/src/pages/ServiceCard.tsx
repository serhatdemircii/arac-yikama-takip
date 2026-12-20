import { useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_SERVICE_INTERVAL_KM, DEFAULT_SERVICE_WARN_KM } from '@ayt/shared';
import { useSettings, useStore } from '../data/StoreContext';
import { parseKm } from './VehicleForm';

/** Ayarlar: km'ye göre bakım uyarısı */
export function ServiceCard() {
  const store = useStore();
  const settings = useSettings();
  const [interval, setIntervalKm] = useState(String(DEFAULT_SERVICE_INTERVAL_KM));
  const [warn, setWarn] = useState(String(DEFAULT_SERVICE_WARN_KM));
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!settings) return;
    setIntervalKm(String(settings.serviceIntervalKm ?? DEFAULT_SERVICE_INTERVAL_KM));
    setWarn(String(settings.serviceWarnKm ?? DEFAULT_SERVICE_WARN_KM));
  }, [settings]);

  async function save(e: FormEvent) {
    e.preventDefault();
    const i = parseKm(interval), w = parseKm(warn);
    if (!i) return setMsg('Bakım aralığı geçersiz.');
    if (!w || w >= i) return setMsg('Uyarı mesafesi bakım aralığından küçük olmalı.');
    await store.saveSettings({ serviceIntervalKm: i, serviceWarnKm: w });
    setMsg('Kaydedildi.');
  }

  return (
    <form className="card" onSubmit={save}>
      <h2 style={{ marginTop: 0 }}>Bakım uyarısı</h2>
      <p className="muted">Yıkamada okunan km, aracın son bakım km'sine bu aralık eklenerek bulunan bakım km'sine yaklaşınca
        yöneticinin telefonuna bildirim gider. Aracın "Son bakım km'si" girilmemişse takip yapılmaz.</p>
      <label>Bakım aralığı (km)<input inputMode="numeric" value={interval} onChange={(e) => { setIntervalKm(e.target.value); setMsg(''); }} /></label>
      <label>Kaç km kala uyarılsın<input inputMode="numeric" value={warn} onChange={(e) => { setWarn(e.target.value); setMsg(''); }} /></label>
      {msg && <p className={msg === 'Kaydedildi.' ? 'muted' : 'error'} role="status">{msg}</p>}
      <button className="btn primary block">Bakım ayarlarını kaydet</button>
    </form>
  );
}
