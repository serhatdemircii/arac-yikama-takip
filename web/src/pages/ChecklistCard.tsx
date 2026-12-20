import { useState, type FormEvent } from 'react';
import { useSettings, useStore } from '../data/StoreContext';
import { useConfirm } from '../Confirm';

/** Ayarlar: yıkamada işaretlenecek kontrol maddeleri */
export function ChecklistCard() {
  const store = useStore();
  const ask = useConfirm();
  const list = useSettings()?.checklist ?? [];
  const [name, setName] = useState('');
  const [error, setError] = useState('');

  async function add(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    if (list.some((x) => x.toLocaleLowerCase('tr') === n.toLocaleLowerCase('tr'))) return setError('Bu madde zaten var.');
    setError('');
    await store.saveSettings({ checklist: [...list, n] });
    setName('');
  }

  async function remove(item: string) {
    if (!(await ask(`"${item}" kontrol listesinden çıkarılsın mı? Eski kayıtlar etkilenmez.`))) return;
    await store.saveSettings({ checklist: list.filter((x) => x !== item) });
  }

  return (
    <div className="card">
      <h2 style={{ marginTop: 0 }}>Yıkama kontrol listesi</h2>
      <p className="muted">Personel bu maddelerin hepsini işaretleyip km yazmadan yıkamayı tamamlayamaz.</p>
      <div className="list" style={{ marginTop: 10, boxShadow: 'none', border: '1px solid var(--line)' }}>
        {list.map((c) => (
          <div className="item" key={c}>
            <div className="main">✅ {c}</div>
            <button className="btn small danger" aria-label={`${c} maddesini sil`} onClick={() => remove(c)}>Sil</button>
          </div>
        ))}
        {list.length === 0 && <div className="empty">Madde yok; yalnız km istenir.</div>}
      </div>
      <form onSubmit={add} className="row" style={{ alignItems: 'flex-end', marginTop: 10 }}>
        <label style={{ flex: 1, margin: 0 }}>Yeni madde
          <input value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setError(''); }} placeholder="ör. Lastik basıncı" />
        </label>
        <button className="btn">Madde ekle</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  );
}
