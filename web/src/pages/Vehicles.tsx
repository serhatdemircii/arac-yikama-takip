import { useMemo, useState } from 'react';
import { DEFAULT_SERVICE_INTERVAL_KM, DEFAULT_SERVICE_WARN_KM, foldTr, istanbulDate, normalizePlate, returnFromService, sendToService, serviceStatus } from '@ayt/shared';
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
  // toplu seçim (silme)
  const [selecting, setSelecting] = useState(false);
  const [sel, setSel] = useState<Set<string>>(new Set());
  const toggleSel = (p: string) => setSel((s) => { const n = new Set(s); if (n.has(p)) n.delete(p); else n.add(p); return n; });
  const stopSelecting = () => { setSelecting(false); setSel(new Set()); };
  async function removeVehicles(plates: string[]) {
    const n = plates.length;
    const text = n === 1
      ? `${vehicles?.find((v) => v.plateNorm === plates[0])?.plate ?? 'Araç'} silinsin mi? Geçmiş yıkama kayıtları raporlarda kalır. Geri alınamaz.`
      : `${n} araç silinsin mi? Geçmiş yıkama kayıtları raporlarda kalır. Geri alınamaz.`;
    if (!(await ask(text))) return false;
    await store.deleteVehicles(plates);
    return true;
  }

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
        {admin && !selecting && <button className="btn small" onClick={() => setSelecting(true)}>Seç</button>}
        {admin && <button className="btn small" onClick={() => setImporting(true)}>Excel'den yükle</button>}
        {admin && <button className="btn small primary" onClick={() => setEditing('new')}><Icon name="plus" size={16} /> Ekle</button>}
      </div>
      <input placeholder="Plaka veya sahip ara" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="seg">
        <button className={!showPassive ? 'on' : ''} onClick={() => setShowPassive(false)}>Aktif</button>
        <button className={showPassive ? 'on' : ''} onClick={() => setShowPassive(true)}>Pasif</button>
      </div>
      {selecting && (
        <div className="row select-bar" style={{ gap: 8, margin: '10px 0' }}>
          <button className="btn small" onClick={() => setSel(new Set(list.map((v) => v.plateNorm)))}>Tümünü seç</button>
          <button className="btn small danger" disabled={sel.size === 0}
            onClick={async () => { if (await removeVehicles([...sel])) stopSelecting(); }}>Seçilenleri sil ({sel.size})</button>
          <span className="spacer" />
          <button className="btn small" onClick={stopSelecting}>Vazgeç</button>
        </div>
      )}
      <div className="list">
        {list.map((v) => { const st = serviceStatus(v, lastKms.get(v.plateNorm) ?? null, cfg); return (
          <div className="item" key={v.plateNorm}>
            {selecting && <input type="checkbox" className="sel-box" aria-label={`${v.plate} seç`} checked={sel.has(v.plateNorm)} onChange={() => toggleSel(v.plateNorm)} />}
            <span className="plate">{v.plate}</span>
            <div className="main">
              <div className="sub" style={{ marginTop: 0, color: 'var(--text)' }}>{v.ownerName || '—'}</div>
              {(v.note || lastKms.has(v.plateNorm)) && <div className="sub">{[v.note, lastKms.has(v.plateNorm) ? `Son km: ${lastKms.get(v.plateNorm)!.toLocaleString('tr-TR')}` : ''].filter(Boolean).join(' · ')}</div>}
              {v.active && v.atServiceSince && <div className="sub"><span className="pill amber">Serviste</span></div>}
              {v.addedBy && <div className="sub"><span className="pill blue">Personel ekledi: {v.addedByName || 'personel'}</span></div>}
              {v.active && st.state === 'soon' && <div className="sub service-soon">🔧 Bakıma {st.remaining!.toLocaleString('tr-TR')} km kaldı</div>}
              {v.active && st.state === 'due' && <div className="sub service-due" role="status">Bakım zamanı geçti</div>}
            </div>
            {admin && v.active && (st.state === 'soon' || st.state === 'due') && (
              <button className="btn small" aria-label={`${v.plate} bakım yapıldı`} onClick={() => setServiced(v)}>Bakım yapıldı</button>
            )}
            {v.ownerPhone && <a className="btn small" href={`tel:${v.ownerPhone}`} aria-label="Ara"><Icon name="phone" size={16} /></a>}
            {admin && v.active && !selecting && <button className="btn small" onClick={() => setEditing(v)}>Düzenle</button>}
            {admin && !v.active && <button className="btn small" onClick={() => store.reactivateVehicle(v.plateNorm, today)}>Aktif et</button>}
          </div>
        ); })}
        {list.length === 0 && <div className="empty">{q ? 'Eşleşen araç yok.' : 'Henüz araç yok.'}</div>}
      </div>

      {editing && (
        <Modal title={editing === 'new' ? 'Araç ekle' : 'Aracı düzenle'} onClose={() => setEditing(null)}>
          <VehicleForm vehicle={editing === 'new' ? undefined : editing} vehicles={vehicles} today={today}
            onSave={(v) => store.saveVehicle(v)} onClose={() => setEditing(null)}
            onRename={store.renameVehicle ? (old, v) => store.renameVehicle!(old, v) : undefined}
            onMerge={store.mergeVehicles ? (old, target) => store.mergeVehicles!(old, target) : undefined} />
          {editing !== 'new' && (
            <button className="btn block" style={{ marginBottom: 8 }} onClick={async () => {
              await store.saveVehicle(editing.atServiceSince ? returnFromService(editing, today) : sendToService(editing, today));
              setEditing(null);
            }}>{editing.atServiceSince ? 'Servisten döndü' : 'Servise gönder'}</button>
          )}
          {editing !== 'new' && (
            <button className="btn danger block" onClick={async () => {
              if (await ask(`${editing.plate} pasife alınsın mı? Geçmiş kayıtları raporlarda kalır.`)) {
                await store.deactivateVehicle(editing.plateNorm, today); setEditing(null);
              }
            }}>Pasife al</button>
          )}
          {editing !== 'new' && (
            <button className="btn danger block" style={{ marginTop: 8 }} onClick={async () => {
              if (await removeVehicles([editing.plateNorm])) setEditing(null);
            }}>Aracı sil</button>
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
