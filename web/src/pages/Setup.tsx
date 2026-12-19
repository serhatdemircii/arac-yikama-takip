import { useState, type FormEvent } from 'react';
import { useStore } from '../data/StoreContext';
import { Icon } from '../Icon';

/** Tablet ilk açılış: yönetici PIN'i ve personel adları. */
export function Setup() {
  const store = useStore();
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [names, setNames] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!/^\d{4}$/.test(pin)) return setError('PIN 4 rakam olmalı.');
    if (pin !== pin2) return setError("PIN'ler aynı değil.");
    const list = names.split('\n').map((n) => n.trim()).filter(Boolean);
    setBusy(true);
    try {
      for (const name of list) await store.saveWasher!({ name, active: true });
      await store.setPin!(pin);
    } catch (err) { setError((err as Error).message); setBusy(false); }
  }

  return (
    <div className="login">
      <form className="card" onSubmit={submit} style={{ maxWidth: 420, width: '100%' }}>
        <div className="brand" style={{ marginBottom: 8 }}><span className="brand-mark"><Icon name="drop" size={18} /></span> Yıkama Takip</div>
        <h1>Kurulum</h1>
        <p className="muted">Araç ekleme, raporlar ve ayarlar bu PIN ile açılır. PIN'i unutmayın; yalnızca yedekten geri dönülebilir.</p>
        <label>Yönetici PIN (4 rakam)
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value)} />
        </label>
        <label>PIN tekrar
          <input type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin2} onChange={(e) => setPin2(e.target.value)} />
        </label>
        <label>Personel adları (her satıra bir ad)
          <textarea rows={6} value={names} onChange={(e) => setNames(e.target.value)} placeholder={'Mehmet Usta\nAli Kaya'} />
        </label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn primary block big" disabled={busy}>Kurulumu bitir</button>
      </form>
    </div>
  );
}
