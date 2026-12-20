import { useMemo, useState } from 'react';
import { DEFAULT_SERVICE_INTERVAL_KM, DEFAULT_SERVICE_WARN_KM, foldTr, istanbulDate, normalizePlate, serviceStatus, WEEKDAY_SHORT } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
import { useAuth } from '../auth/AuthProvider';
import { useLastKms, useSettings, useStore, useVehicles } from '../data/StoreContext';
import { Icon } from '../Icon';
import { Modal } from '../Modal';
import { useConfirm } from '../Confirm';
import { parseKm, VehicleForm } from './VehicleForm';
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
  const settings = useSettings();
  const cfg = { intervalKm: settings?.serviceIntervalKm ?? DEFAULT_SERVICE_INTERVAL_KM, warnKm: settings?.serviceWarnKm ?? DEFAULT_SERVICE_WARN_KM };
  const [serviced, setServiced] = useState<Vehicle | null>(null);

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
        {list.map((v) => { const st = serviceStatus(v, lastKms.get(v.plateNorm) ?? null, cfg); return (
          <div className="item" key={v.plateNorm}>
            <span className="plate">{v.plate}</span>
            <div className="main">
              <div className="sub" style={{ marginTop: 0, color: 'var(--text)' }}>{v.ownerName || '—'}</div>
              <div className="sub">{v.washDays.map((d) => WEEKDAY_SHORT[d]).join(', ')}{v.note ? ` · ${v.note}` : ''}{lastKms.has(v.plateNorm) ? ` · Son km: ${lastKms.get(v.plateNorm)!.toLocaleString('tr-TR')}` : ''}</div>
              {v.addedBy && <div className="sub"><span className="pill blue">Personel ekledi: {v.addedByName || 'personel'}</span></div>}
              {v.active && st.state === 'soon' && <div className="sub service-soon">🔧 Bakıma {st.remaining!.toLocaleString('tr-TR')} km kaldı</div>}
              {v.active && st.state === 'due' && <div className="sub service-due" role="status">Bakım zamanı geçti</div>}
            </div>
            {admin && v.active && (st.state === 'soon' || st.state === 'due') && (
              <button className="btn small" aria-label={`${v.plate} bakım yapıldı`} onClick={() => setServiced(v)}>Bakım yapıldı</button>
            )}
            {v.ownerPhone && <a className="btn small" href={`tel:${v.ownerPhone}`} aria-label="Ara"><Icon name="phone" size={16} /></a>}
            {admin && v.active && <button className="btn small" onClick={() => setEditing(v)}>Düzenle</button>}
            {admin && !v.active && <button className="btn small" onClick={() => store.reactivateVehicle(v.plateNorm, today)}>Aktif et</button>}
          </div>
        ); })}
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
      {serviced && (
        <Modal title={`${serviced.plate} bakım yapıldı`} onClose={() => setServiced(null)}>
          <ServiceDone initialKm={lastKms.get(serviced.plateNorm) ?? null}
            onSave={(km) => store.saveVehicle({ ...serviced, lastServiceKm: km })} onClose={() => setServiced(null)} />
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

function ServiceDone({ initialKm, onSave, onClose }: { initialKm: number | null; onSave: (km: number) => Promise<void>; onClose: () => void }) {
  const [km, setKm] = useState(initialKm?.toString() ?? '');
  const [error, setError] = useState('');
  return (
    <form onSubmit={async (e) => {
      e.preventDefault();
      const n = parseKm(km);
      if (!n) return setError('Km geçersiz');
      await onSave(n); onClose();
    }}>
      <label>Bakımın yapıldığı km<input inputMode="numeric" value={km} onChange={(e) => { setKm(e.target.value); setError(''); }} /></label>
      <p className="muted">Sonraki bakım bu km'ye göre hesaplanır.</p>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block">Kaydet</button>
    </form>
  );
}
