import { useEffect, useMemo, useState } from 'react';
import { extractPlates, formatPlate, isExpected, isValidPlate, matchPlate, normalizePlate, weekdayOf } from '@ayt/shared';
import type { Vehicle, Weekday } from '@ayt/shared';
import { DayPicker } from './VehicleForm';
import { useLocal, useStore, useWashers } from '../data/StoreContext';
import { useAuth } from '../auth/AuthProvider';
import type { WasherRef } from '../data/store';
import { downscale } from '../lib/image';
import { Modal } from '../Modal';
import { Icon } from '../Icon';

interface Props {
  photo: File; date: string; isToday: boolean;
  expected: Vehicle[]; vehicles: Vehicle[]; arrived: Set<string>;
  onMark: (v: Vehicle, washer: WasherRef) => Promise<void>; onRetake: () => void; onClose: () => void;
}

type State = { kind: 'reading' } | { kind: 'done'; plate: string | null; vehicle: Vehicle | null; near: Vehicle[] } | { kind: 'failed' };

/** Okuma bu süreden uzun sürerse "okunamadı" gösterilir; personel yazarak devam eder. */
export const READ_TIMEOUT_MS = 30_000;

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('zaman aşımı')), ms);
    p.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

async function prepare(f: File): Promise<Blob> {
  return typeof createImageBitmap === 'function' ? downscale(f).catch(() => f) : f;
}

export function ScanSheet({ photo, date, isToday, expected, vehicles, arrived, onMark, onRetake, onClose }: Props) {
  const store = useStore();
  const [state, setState] = useState<State>({ kind: 'reading' });
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const { user } = useAuth();
  const washers = useWashers().filter((w) => w.active);
  const local = useLocal();
  // tablette varsayılan yıkayan seçili kişidir ve kartta değiştirilince hatırlanır
  const [washerUid, setWasherUidState] = useState(local ? local.currentWasher ?? '' : user?.uid ?? '');
  const setWasherUid = (uid: string) => { setWasherUidState(uid); if (local) store.setCurrentWasher!(uid || null); };
  const found = washers.find((w) => w.uid === washerUid);
  const washer: WasherRef | null = found ?? (local ? null : { uid: user?.uid ?? '', name: user?.name ?? '' });
  const preview = useMemo(() => (typeof URL.createObjectURL === 'function' ? URL.createObjectURL(photo) : ''), [photo]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const text = await withTimeout(prepare(photo).then((img) => store.readPlate(img)), READ_TIMEOUT_MS);
        const m = matchPlate(extractPlates(text), expected, vehicles);
        if (live) setState(m.plate ? { kind: 'done', ...m } : { kind: 'failed' });
      } catch {
        if (live) setState({ kind: 'failed' });
      }
    })();
    return () => { live = false; };
  }, [store, photo, expected, vehicles]);

  const typedNorm = normalizePlate(typed);
  const typedVehicle = typed ? vehicles.find((v) => v.plateNorm === typedNorm) ?? null : null;
  const shown = typed ? typedVehicle : state.kind === 'done' ? state.vehicle : null;
  // kayıtsız ama geçerli plaka: belirgin uyarı ve "Bu aracı kaydet"
  const unknownPlate = typed
    ? (!typedVehicle && isValidPlate(typedNorm) ? typedNorm : null)
    : state.kind === 'done' && !state.vehicle && state.plate ? normalizePlate(state.plate) : null;
  const [adding, setAdding] = useState<string | null>(null);

  async function addVehicle(v: Vehicle) {
    const staff = user?.role !== 'admin';
    const nv: Vehicle = staff && user
      ? { ...v, addedBy: user.uid, addedByName: user.name, addedNotified: false }
      : v;
    await store.saveVehicle(nv);
    setAdding(null);
    await mark(nv);
  }

  if (adding) {
    return (
      <Modal title="Yeni araç" onClose={() => setAdding(null)}>
        <QuickAdd plateNorm={adding} date={date} vehicles={vehicles} onSave={addVehicle} />
      </Modal>
    );
  }

  async function mark(v: Vehicle) {
    setBusy(true);
    if (!washer) { setBusy(false); return setError('Önce yıkayanı seçin.'); }
    try { await onMark(v, { uid: washer.uid, name: washer.name }); onClose(); }
    catch { setError(`${v.plate} kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.`); }
    finally { setBusy(false); }
  }

  function verdict(v: Vehicle) {
    // günü belirsiz araç (yıkama günü seçilmemiş) her gün yıkanabilir
    if (v.washDays.length > 0 && !isExpected(v, date)) return <p className="notice">{isToday ? 'Bu aracın bugün yıkama günü değil.' : 'Bu aracın bu tarihte yıkama günü değil.'}</p>;
    if (arrived.has(v.plateNorm)) return <p className="ok-notice">Bu araç zaten işaretli.</p>;
    return <button className="btn primary block big" disabled={busy} onClick={() => mark(v)}>Kontrole geç</button>;
  }

  return (
    <Modal title="Okunan plaka" onClose={onClose}>
      <div className="scan">
        {preview && <img className="scan-photo" src={preview} alt="Çekilen fotoğraf" />}
        {error && <p className="error" role="alert">{error}</p>}
        {state.kind === 'reading' && <div className="scan-reading"><span className="spinner" /> Okunuyor…</div>}
        {state.kind === 'failed' && !typed && <p className="notice">Plaka okunamadı. Tekrar çekin ya da plakayı yazın.</p>}

        {shown && (
          <div className="scan-result">
            <span className="plate big">{shown.plate}</span>
            <div className="scan-owner">{shown.ownerName || '—'}</div>
            {verdict(shown)}
          </div>
        )}

        {unknownPlate && (
          <div className="notice unknown-plate">
            <span className="plate big muted-plate">{formatPlate(unknownPlate)}</span>
            <p style={{ margin: '8px 0 4px', fontWeight: 700 }}>{formatPlate(unknownPlate)} kayıtlı değil.</p>
            <p style={{ margin: '0 0 10px' }}>Plaka yanlış okunduysa düzeltin ya da yeni aracı kaydedin.</p>
            <button className="btn primary block" onClick={() => setAdding(unknownPlate)}><Icon name="plus" size={18} /> Bu aracı kaydet</button>
          </div>
        )}
        {!typed && state.kind === 'done' && !state.vehicle && (
          <>
            {state.near.length > 0 && (
              <>
                <h3 className="scan-h">Bunu mu demek istediniz?</h3>
                <div className="list">
                  {state.near.map((v) => (
                    <button key={v.plateNorm} className="item item-btn" disabled={busy || arrived.has(v.plateNorm)} onClick={() => mark(v)}>
                      <span className="plate">{v.plate}</span>
                      <span className="main sub" style={{ marginTop: 0 }}>{v.ownerName}</span>
                      <span className="pill blue">Yıkandı</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </>
        )}

        {state.kind !== 'reading' && (local || user?.role === 'admin') && (washers.length > 1 || (local && !washer)) && (
          <label className="scan-type">Yıkayan
            <select value={washer?.uid ?? ''} onChange={(e) => setWasherUid(e.target.value)}>
              {!washer && <option value="">Seçin…</option>}
              {washers.map((w) => <option key={w.uid} value={w.uid}>{w.name}</option>)}
            </select>
          </label>
        )}
        {state.kind !== 'reading' && (
          <>
            <label className="scan-type">Plakayı yazın
              <input value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Yanlış okunduysa düzeltin"
                autoCapitalize="characters" autoComplete="off" spellCheck={false} />
            </label>
            {typed && !typedVehicle && !unknownPlate && typedNorm.length >= 5 && <p className="muted">Bu plaka kayıtlı değil.</p>}
            <button className="btn block" onClick={onRetake}><Icon name="camera" size={18} /> Tekrar çek</button>
          </>
        )}
      </div>
    </Modal>
  );
}

/** Okuma ekranından hızlı araç kaydı: plaka, sahibi, yıkama günü (bugün seçili) */
function QuickAdd({ plateNorm, date, vehicles, onSave }: { plateNorm: string; date: string; vehicles: Vehicle[]; onSave: (v: Vehicle) => Promise<void> }) {
  const [plate, setPlate] = useState(formatPlate(plateNorm));
  const [ownerName, setOwnerName] = useState('');
  const [ownerPhone, setOwnerPhone] = useState('');
  const [washDays, setWashDays] = useState<Weekday[]>([weekdayOf(date)]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const norm = normalizePlate(plate);
    if (!isValidPlate(norm)) return setError('Geçersiz plaka');
    if (vehicles.some((v) => v.plateNorm === norm)) return setError('Bu plaka zaten kayıtlı');
    setBusy(true);
    try {
      await onSave({ plateNorm: norm, plate: formatPlate(norm), ownerName: ownerName.trim(), ownerPhone: ownerPhone.trim(),
        washDays, note: '', active: true, createdDate: date, deactivatedDate: null });
    } catch {
      setError('Kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.');
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <label>Plaka<input value={plate} onChange={(e) => { setPlate(e.target.value); setError(''); }} autoCapitalize="characters" autoComplete="off" /></label>
      <label>Sahibi / sorumlusu<input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></label>
      <label>Telefon<input type="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="05xx xxx xx xx" /></label>
      <div className="muted" style={{ marginTop: 10 }}>Yıkama günü</div>
      <DayPicker value={washDays} onChange={(d) => { setWashDays(d); setError(''); }} />
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block" disabled={busy}>Kaydet ve kontrole geç</button>
    </form>
  );
}
