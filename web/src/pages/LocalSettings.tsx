import { useRef, useState, type FormEvent } from 'react';
import { istanbulDate } from '@ayt/shared';
import { useLocal, useStore, useWashers } from '../data/StoreContext';
import { saveFile } from '../lib/saveFile';
import { useConfirm } from '../Confirm';
import { formatDateTr } from './DayView';

/** Tablet ayarları: personel listesi, yedek, PIN değiştirme. */
export function LocalSettings({ onToast }: { onToast: (t: string) => void }) {
  const store = useStore();
  const washers = useWashers();
  const local = useLocal();
  const ask = useConfirm();
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [pinError, setPinError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  async function add(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    await store.saveWasher!({ name, active: true });
    setName('');
  }

  async function rename(uid: string, current: string, active: boolean) {
    const next = window.prompt('Yeni ad', current)?.trim();
    if (next && next !== current) await store.saveWasher!({ uid, name: next, active });
  }

  async function backup() {
    const text = store.exportBackup!();
    try {
      await saveFile(`yikama-yedek-${istanbulDate(store.now())}.json`, new Blob([text], { type: 'application/json' }));
      onToast('Yedek dosyası hazırlandı. Güvenli bir yere (Drive, e-posta) gönderin.');
    } catch (e) { onToast(`Yedek kaydedilemedi: ${(e as Error).message}`); }
  }

  async function restore(file: File | undefined) {
    if (!file) return;
    if (!(await ask('Yedekteki veriler bu cihazdaki tüm verilerin yerini alacak. Devam edilsin mi?'))) return;
    try { await store.importBackup!(await file.text()); onToast('Yedek yüklendi.'); }
    catch (e) { onToast((e as Error).message); }
    finally { if (fileRef.current) fileRef.current.value = ''; }
  }

  async function changePin(e: FormEvent) {
    e.preventDefault();
    if (pin !== pin2) { setPinError("PIN'ler aynı değil."); return; }
    setPinError('');
    try { await store.setPin!(pin); setPin(''); setPin2(''); onToast('PIN değiştirildi.'); }
    catch (err) { setPinError((err as Error).message); }
  }

  return (
    <>
      <div className="card">
        <h2 style={{ marginTop: 0 }}>Personel</h2>
        <form onSubmit={add} className="row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: 1, margin: 0 }}>Yeni personel adı
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="btn">Personel ekle</button>
        </form>
        <div className="list" style={{ marginTop: 10, boxShadow: 'none', border: '1px solid var(--line)' }}>
          {washers.map((w) => (
            <div className="item" key={w.uid}>
              <div className="main">{w.name}{!w.active && <div className="sub">Pasif</div>}</div>
              <button className="btn small" onClick={() => rename(w.uid, w.name, w.active)}>Adı düzelt</button>
              <button className="btn small" onClick={() => store.saveWasher!({ ...w, active: !w.active })}>{w.active ? 'Pasif yap' : 'Aktif et'}</button>
            </div>
          ))}
          {washers.length === 0 && <div className="empty">Personel yok.</div>}
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Yedek</h2>
        <p className="muted">
          Veriler yalnız bu cihazda durur. Haftada bir yedek alıp Drive'a ya da e-postanıza gönderin.
          {' '}{local?.lastBackupAt ? `Son yedek: ${formatDateTr(istanbulDate(new Date(local.lastBackupAt)))}.` : 'Henüz yedek alınmadı.'}
        </p>
        <div className="row">
          <button className="btn primary" onClick={backup}>Yedek al</button>
          <button className="btn" onClick={() => fileRef.current?.click()}>Yedekten yükle</button>
          <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} aria-label="Yedek dosyası"
            onChange={(e) => restore(e.target.files?.[0])} />
        </div>
      </div>

      <div className="card">
        <h2 style={{ marginTop: 0 }}>Yönetici PIN</h2>
        <form onSubmit={changePin} className="row" style={{ alignItems: 'flex-end' }}>
          <label style={{ flex: 1, margin: 0 }}>Yeni PIN (4 rakam)
            <input type="password" inputMode="numeric" maxLength={4} autoComplete="off" value={pin} onChange={(e) => setPin(e.target.value)} />
          </label>
          <label style={{ flex: 1, margin: 0 }}>Yeni PIN tekrar
            <input type="password" inputMode="numeric" maxLength={4} autoComplete="off" value={pin2} onChange={(e) => setPin2(e.target.value)} />
          </label>
          <button className="btn">PIN'i değiştir</button>
        </form>
        {pinError && <p className="error" role="alert">{pinError}</p>}
      </div>
    </>
  );
}
