import { useRef, useState } from 'react';
import { DEFAULT_CHECKLIST, extractKm } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
import { Modal } from '../Modal';
import { Icon } from '../Icon';
import { useConfirm } from '../Confirm';
import { useSettings, useStore } from '../data/StoreContext';
import type { WashDetails, WasherRef } from '../data/store';
import { downscale } from '../lib/image';
import { washPhoto } from '../lib/washPhoto';

export const MAX_KM = 2_000_000;
const fmt = (n: number) => n.toLocaleString('tr-TR');

/**
 * Yıkamanın son adımı: kontrol maddeleri tek tek işaretlenir ve km girilir.
 * Hepsi tamamlanmadan "Yıkamayı tamamla" açılmaz.
 */
export function WashCheckSheet({ vehicle, washer, date, onDone, onClose }: {
  vehicle: Vehicle; washer: WasherRef; date: string;
  onDone: (d: WashDetails) => Promise<void>; onClose: () => void;
}) {
  const store = useStore();
  const ask = useConfirm();
  const checklist = useSettings()?.checklist ?? [...DEFAULT_CHECKLIST];
  const [done, setDone] = useState<Set<string>>(new Set());
  const [km, setKm] = useState('');
  const [reading, setReading] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  // yıkanmış aracın fotoğrafı: fotoğraf saklayabilen veri katmanında zorunlu
  const needPhoto = !!store.loadPhoto;
  const [photo, setPhoto] = useState<string | null>(null);
  const [shooting, setShooting] = useState(false);
  const photoRef = useRef<HTMLInputElement>(null);
  const prev = store.lastKm?.(vehicle.plateNorm, date) ?? null;

  const kmNum = /^\d{1,7}$/.test(km) ? Number(km) : null;
  const kmOk = kmNum !== null && kmNum <= MAX_KM;
  const allChecked = checklist.every((c) => done.has(c));
  const ready = allChecked && kmOk && (!needPhoto || !!photo) && !busy && !shooting;

  function toggle(c: string) {
    setDone((s) => { const n = new Set(s); if (n.has(c)) n.delete(c); else n.add(c); return n; });
  }

  async function readPhoto(f: File | undefined) {
    if (!f) return;
    setReading(true); setError('');
    try {
      const img = typeof createImageBitmap === 'function' ? await downscale(f).catch(() => f) : f;
      const found = extractKm(await store.readPlate(img));
      if (found === null) setError('Km okunamadı. Tekrar çekin ya da yazın.');
      else setKm(String(found));
    } catch { setError('Km okunamadı. Tekrar çekin ya da yazın.'); }
    finally { setReading(false); if (fileRef.current) fileRef.current.value = ''; }
  }

  async function takePhoto(f: File | undefined) {
    if (!f) return;
    setShooting(true); setError('');
    try { setPhoto(await washPhoto(f)); }
    catch (e) { setError((e as Error).message || 'Fotoğraf işlenemedi; tekrar çekin.'); }
    finally { setShooting(false); if (photoRef.current) photoRef.current.value = ''; }
  }

  async function finish() {
    if (!ready || kmNum === null) return;
    if (prev !== null && kmNum < prev
      && !(await ask(`Önceki kayıt ${fmt(prev)} km, şimdi ${fmt(kmNum)} km yazıldı. Km doğru mu?`))) return;
    setBusy(true); setError('');
    try { await onDone({ km: kmNum, checks: checklist.filter((c) => done.has(c)), ...(photo ? { photo } : {}) }); }
    catch { setError(`${vehicle.plate} kaydedilemedi. Tekrar deneyin.`); setBusy(false); }
  }

  return (
    <Modal title="Yıkama kontrolü" onClose={onClose}>
      <div className="row" style={{ margin: '6px 0 12px' }}>
        <span className="plate">{vehicle.plate}</span>
        <span className="muted" style={{ marginLeft: 8 }}>Yıkayan: {washer.name}</span>
      </div>
      {checklist.length > 0 && (
        <div className="checks">
          {checklist.map((c) => (
            <label key={c} className={`check${done.has(c) ? ' on' : ''}`}>
              <input type="checkbox" checked={done.has(c)} onChange={() => toggle(c)} />
              <span>{c}</span>
            </label>
          ))}
        </div>
      )}
      <label style={{ marginTop: 12 }}>Kilometre
        <div className="row" style={{ gap: 8 }}>
          <input inputMode="numeric" autoComplete="off" value={km} placeholder="ör. 85400" style={{ flex: 1 }}
            onChange={(e) => setKm(e.target.value.replace(/\D/g, '').slice(0, 7))} />
          <button type="button" className="btn" disabled={reading} onClick={() => fileRef.current?.click()} aria-label="Km fotoğrafı">
            {reading ? <span className="spinner" /> : <Icon name="camera" size={18} />}
          </button>
        </div>
      </label>
      <input ref={fileRef} type="file" accept="image/*" capture="environment" aria-label="Km fotoğrafı çek" style={{ display: 'none' }}
        onChange={(e) => readPhoto(e.target.files?.[0])} />
      {prev !== null && <p className="muted" style={{ margin: '4px 0 0' }}>Önceki kayıt: {fmt(prev)} km</p>}
      {km && !kmOk && <p className="error">Km en fazla {fmt(MAX_KM)} olabilir.</p>}
      {needPhoto && (
        <div className="wash-photo">
          <div className="muted" style={{ margin: '12px 0 6px' }}>Yıkanmış aracın fotoğrafı</div>
          {photo && <img src={photo} alt="Yıkanmış araç" className="wash-photo-img" />}
          <button type="button" className={`btn block${photo ? '' : ' primary'}`} disabled={shooting} onClick={() => photoRef.current?.click()}>
            {shooting ? <span className="spinner" /> : <Icon name="camera" size={18} />} {photo ? 'Fotoğrafı yeniden çek' : 'Fotoğraf çek'}
          </button>
          <input ref={photoRef} type="file" accept="image/*" capture="environment" aria-label="Yıkanmış aracın fotoğrafını çek" style={{ display: 'none' }}
            onChange={(e) => takePhoto(e.target.files?.[0])} />
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block big" style={{ marginTop: 14 }} disabled={!ready} onClick={finish}>Yıkamayı tamamla</button>
      {!allChecked && <p className="muted center" style={{ marginTop: 6 }}>Tüm maddeleri işaretleyin.</p>}
      {allChecked && needPhoto && !photo && <p className="muted center" style={{ marginTop: 6 }}>Yıkanmış aracın fotoğrafını çekin.</p>}
    </Modal>
  );
}
