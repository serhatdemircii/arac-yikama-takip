import { useState } from 'react';
import { parseVehicleRows, WEEKDAY_SHORT } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
import { downloadXlsx, readRows, TEMPLATE } from '../lib/exportXlsx';
import { Icon } from '../Icon';
import { EMBED_BLOCKED, IS_EMBED } from '../lib/embed';

interface Props { vehicles: Vehicle[]; today: string; onImport: (vs: Vehicle[]) => Promise<void>; onClose: () => void }

export function ImportVehicles({ vehicles, today, onImport, onClose }: Props) {
  const [result, setResult] = useState<ReturnType<typeof parseVehicleRows> | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function pick(file: File | undefined) {
    if (!file) return;
    setError(''); setResult(null);
    try {
      const rows = await readRows(file);
      setResult(parseVehicleRows(rows, new Set(vehicles.map((v) => v.plateNorm)), today));
    } catch {
      setError('Dosya okunamadı. Lütfen .xlsx veya .csv dosyası seçin.');
    }
  }

  async function save() {
    if (!result) return;
    setBusy(true);
    try { await onImport(result.vehicles); onClose(); }
    catch (e) { setError((e as Error).message); }
    finally { setBusy(false); }
  }

  return (
    <div>
      <p className="muted">Sütunlar: <b>Plaka, Sahibi, Telefon, Yıkama Günü, Not</b>. Birden fazla gün virgülle yazılabilir (ör. "Salı, Cuma").</p>
      <button className="btn small" onClick={() => (IS_EMBED ? setError(EMBED_BLOCKED) : downloadXlsx('arac-sablonu.xlsx', { Araçlar: TEMPLATE }))}>
        <Icon name="download" size={16} /> Şablonu indir
      </button>
      <label>Dosya seç<input type="file" accept=".xlsx,.csv" onChange={(e) => pick(e.target.files?.[0])} /></label>
      {error && <p className="error">{error}</p>}
      {result && (
        <>
          {result.errors.length > 0 && (
            <div className="notice" style={{ margin: '10px 0' }}>
              <b>{result.errors.length} satır atlanacak:</b>
              <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                {result.errors.slice(0, 20).map((e) => <li key={e.row}>Satır {e.row}: {e.message}</li>)}
              </ul>
            </div>
          )}
          <div className="list" style={{ maxHeight: 260, overflowY: 'auto' }}>
            {result.vehicles.map((v) => (
              <div className="item" key={v.plateNorm}>
                <span className="plate">{v.plate}</span>
                <div className="main"><div className="sub">{v.ownerName || '—'} · {v.washDays.length ? v.washDays.map((d) => WEEKDAY_SHORT[d]).join(', ') : 'Günü belirsiz'}</div></div>
              </div>
            ))}
            {result.vehicles.length === 0 && <div className="empty">Eklenecek araç yok.</div>}
          </div>
          <button className="btn primary block" disabled={busy || result.vehicles.length === 0} onClick={save}>
            {result.vehicles.length} aracı kaydet
          </button>
        </>
      )}
    </div>
  );
}
