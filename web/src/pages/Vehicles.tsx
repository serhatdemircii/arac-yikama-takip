import { useMemo, useState } from 'react';
import { foldTr, istanbulDate, normalizePlate, WEEKDAY_SHORT } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
import { useAuth } from '../auth/AuthProvider';
import { useLastKms, useStore, useVehicles } from '../data/StoreContext';
import { Icon } from '../Icon';
import { Modal } from '../Modal';
import { useConfirm } from '../Confirm';
import { VehicleForm } from './VehicleForm';
import { ImportVehicles } from './ImportVehicles';

export function Vehicles() {
  const store = useStore();
  const { user } = useAuth();
  const admin = user?.role === 'admin';
  const vehicles = useVehicles();
  const lastKms = useLastKms();
  const today = istanbulDate(store.now());
  const [q, setQ] = useState('');
  const [showPassive, setShowPassive] = useState(false);
  const [editing, setEditing] = useState<Vehicle | 'new' | null>(null);
  const [importing, setImporting] = useState(false);
  const ask = useConfirm();

  const list = useMemo(() => {
    if (!vehicles) return [];
    const qp = normalizePlate(q);
    const qf = foldTr(q);
    return vehicles
      .filter((v) => v.active !== showPassive)
      .filter((v) => !q || v.plateNorm.includes(qp) || foldTr(v.ownerName).includes(qf))
      .sort((a, b) => a.plateNorm.localeCompare(b.plateNorm));
  }, [vehicles, q, showPassive]);

  if (!vehicles) return <p className="muted center">Yükleniyor…</p>;
  const activeCount = vehicles.filter((v) => v.active).length;

  return (
    <div>
      <div className="page-head">
        <div><h1>Araçlar</h1><div className="sub-title">{activeCount} aktif araç</div></div>
        <span className="spacer" />
        {admin && <button className="btn small" onClick={() => setImporting(true)}>Excel'den yükle</button>}
        {admin && <button className="btn small primary" onClick={() => setEditing('new')}><Icon name="plus" size={16} /> Ekle</button>}
      </div>
      <input placeholder="Plaka veya sahip ara" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="seg">
        <button className={!showPassive ? 'on' : ''} onClick={() => setShowPassive(false)}>Aktif</button>
        <button className={showPassive ? 'on' : ''} onClick={() => setShowPassive(true)}>Pasif</button>
      </div>
      <div className="list">
        {list.map((v) => (
          <div className="item" key={v.plateNorm}>
            <span className="plate">{v.plate}</span>
            <div className="main">
              <div className="sub" style={{ marginTop: 0, color: 'var(--text)' }}>{v.ownerName || '—'}</div>
              <div className="sub">{v.washDays.map((d) => WEEKDAY_SHORT[d]).join(', ')}{v.note ? ` · ${v.note}` : ''}{lastKms.has(v.plateNorm) ? ` · Son km: ${lastKms.get(v.plateNorm)!.toLocaleString('tr-TR')}` : ''}</div>
            </div>
            {v.ownerPhone && <a className="btn small" href={`tel:${v.ownerPhone}`} aria-label="Ara"><Icon name="phone" size={16} /></a>}
            {admin && v.active && <button className="btn small" onClick={() => setEditing(v)}>Düzenle</button>}
            {admin && !v.active && <button className="btn small" onClick={() => store.reactivateVehicle(v.plateNorm, today)}>Aktif et</button>}
          </div>
        ))}
        {list.length === 0 && <div className="empty">{q ? 'Eşleşen araç yok.' : 'Henüz araç yok.'}</div>}
      </div>

      {editing && (
        <Modal title={editing === 'new' ? 'Araç ekle' : 'Aracı düzenle'} onClose={() => setEditing(null)}>
          <VehicleForm vehicle={editing === 'new' ? undefined : editing} vehicles={vehicles} today={today}
            onSave={(v) => store.saveVehicle(v)} onClose={() => setEditing(null)} />
          {editing !== 'new' && (
            <button className="btn danger block" onClick={async () => {
              if (await ask(`${editing.plate} pasife alınsın mı? Geçmiş kayıtları raporlarda kalır.`)) {
                await store.deactivateVehicle(editing.plateNorm, today); setEditing(null);
              }
            }}>Pasife al</button>
          )}
        </Modal>
      )}
      {importing && (
        <Modal title="Excel'den araç yükle" onClose={() => setImporting(false)}>
          <ImportVehicles vehicles={vehicles} today={today} onImport={(vs) => store.importVehicles(vs)} onClose={() => setImporting(false)} />
        </Modal>
      )}
    </div>
  );
}
