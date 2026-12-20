import { useEffect, useMemo, useState } from 'react';
import { extractPlates, formatPlate, isExpected, matchPlate, normalizePlate } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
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

  async function mark(v: Vehicle) {
    setBusy(true);
    if (!washer) { setBusy(false); return setError('Önce yıkayanı seçin.'); }
    try { await onMark(v, { uid: washer.uid, name: washer.name }); onClose(); }
    catch { setError(`${v.plate} kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.`); }
    finally { setBusy(false); }
  }

  function verdict(v: Vehicle) {
    if (!isExpected(v, date)) return <p className="notice">{isToday ? 'Bu aracın bugün yıkama günü değil.' : 'Bu aracın bu tarihte yıkama günü değil.'}</p>;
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

        {!typed && state.kind === 'done' && !state.vehicle && (
          <>
            <div className="scan-result">
              <span className="plate big muted-plate">{formatPlate(state.plate ?? '')}</span>
              <div className="muted">Bu plaka kayıtlı değil.</div>
            </div>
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
            {typed && !typedVehicle && typedNorm.length >= 5 && <p className="muted">Bu plaka kayıtlı değil.</p>}
            <button className="btn block" onClick={onRetake}><Icon name="camera" size={18} /> Tekrar çek</button>
          </>
        )}
      </div>
    </Modal>
  );
}
