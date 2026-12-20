import { useMemo, useState } from 'react';
import type { Vehicle } from '@ayt/shared';
import { useAssignments, useStore, useWashers } from '../data/StoreContext';
import { Modal } from '../Modal';

/** Yönetici: o günün yıkanmamış araçlarını personele atar (her gün yeniden karar verilir) */
export function AssignSheet({ date, vehicles, onClose }: { date: string; vehicles: Vehicle[]; onClose: () => void }) {
  const store = useStore();
  const assignments = useAssignments(date);
  const washers = useWashers().filter((w) => w.active);
  const [who, setWho] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const list = useMemo(() => [...vehicles].sort((a, b) => a.plateNorm.localeCompare(b.plateNorm)), [vehicles]);

  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const v of list) { const w = assignments.get(v.plateNorm); if (w) c.set(w.name, (c.get(w.name) ?? 0) + 1); }
    return [...c].sort((a, b) => a[0].localeCompare(b[0], 'tr'));
  }, [list, assignments]);
  const unassigned = list.filter((v) => !assignments.has(v.plateNorm)).length;

  function toggle(p: string) {
    setPicked((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  }
  async function apply(remove: boolean) {
    const w = washers.find((x) => x.uid === who);
    if (!remove && !w) return setError('Önce personeli seçin.');
    setBusy(true); setError('');
    try {
      await store.assign!(date, [...picked], remove ? null : { uid: w!.uid, name: w!.name });
      setPicked(new Set());
    } catch { setError('Kaydedilemedi. Bağlantınızı kontrol edip tekrar deneyin.'); }
    finally { setBusy(false); }
  }

  return (
    <Modal title="Araç ata" onClose={onClose}>
      <label>Personel
        <select value={who} onChange={(e) => { setWho(e.target.value); setError(''); }}>
          <option value="">Seçin…</option>
          {washers.map((w) => <option key={w.uid} value={w.uid}>{w.name}</option>)}
        </select>
      </label>
      <div className="assign-counts muted">
        {counts.map(([name, n]) => <div key={name}>{name}: {n} araç</div>)}
        <div>Atanmamış: {unassigned} araç</div>
      </div>
      <div className="list" style={{ marginTop: 10, boxShadow: 'none', border: '1px solid var(--line)' }}>
        {list.map((v) => {
          const w = assignments.get(v.plateNorm);
          return (
            <label key={v.plateNorm} className={`item check-row${picked.has(v.plateNorm) ? ' on' : ''}`}>
              <input type="checkbox" checked={picked.has(v.plateNorm)} onChange={() => toggle(v.plateNorm)} aria-label={`${v.plate} ${w ? `(${w.name})` : ''}`.trim()} />
              <span className="plate">{v.plate}</span>
              <span className="main sub" style={{ marginTop: 0 }}>{v.ownerName}</span>
              {v.washDays.length === 0 && <span className="pill gray">günü belirsiz</span>}
              <span className={`pill ${w ? 'blue' : 'gray'}`}>{w ? w.name : 'atanmamış'}</span>
            </label>
          );
        })}
        {list.length === 0 && <div className="empty">Yıkanmamış araç yok.</div>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row" style={{ gap: 8, marginTop: 12 }}>
        <button className="btn primary" style={{ flex: 1 }} disabled={busy || picked.size === 0} onClick={() => apply(false)}>Ata ({picked.size})</button>
        <button className="btn" disabled={busy || picked.size === 0} onClick={() => apply(true)}>Atamayı kaldır ({picked.size})</button>
      </div>
    </Modal>
  );
}
