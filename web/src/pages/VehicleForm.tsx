import { useState, type FormEvent } from 'react';
import { formatPlate, isValidPlate, normalizePlate } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
import { MAX_KM } from './WashCheckSheet';

/** Boş: null; geçersiz: false; yoksa km (binlik nokta/boşluk kabul edilir) */
export function parseKm(raw: string): number | null | false {
  const t = raw.replace(/[.\s]/g, '');
  if (!t) return null;
  if (!/^\d+$/.test(t)) return false;
  const n = Number(t);
  return n <= MAX_KM ? n : false;
}

interface Props {
  vehicle?: Vehicle; vehicles: Vehicle[]; today: string;
  onSave: (v: Vehicle) => Promise<void>; onClose: () => void;
  /** Verilirse düzenlemede plaka da düzeltilebilir (geçmiş kayıtlar taşınır) */
  onRename?: (oldPlate: string, v: Vehicle) => Promise<void>;
}

export function VehicleForm({ vehicle, vehicles, today, onSave, onClose, onRename }: Props) {
  const [plate, setPlate] = useState(vehicle?.plate ?? '');
  const [ownerName, setOwnerName] = useState(vehicle?.ownerName ?? '');
  const [ownerPhone, setOwnerPhone] = useState(vehicle?.ownerPhone ?? '');
  const [note, setNote] = useState(vehicle?.note ?? '');
  const [serviceKm, setServiceKm] = useState(vehicle?.lastServiceKm?.toString() ?? '');
  const [intervalKm, setIntervalKm] = useState(vehicle?.serviceIntervalKm?.toString() ?? '');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const plateNorm = normalizePlate(plate);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!isValidPlate(plateNorm)) return setError('Geçersiz plaka');
    const renaming = !!vehicle && plateNorm !== vehicle.plateNorm;
    if ((!vehicle || renaming) && vehicles.some((v) => v.plateNorm === plateNorm)) return setError('Bu plaka zaten kayıtlı');
    const lastServiceKm = parseKm(serviceKm);
    const serviceIntervalKm = parseKm(intervalKm);
    if (lastServiceKm === false) return setError("Son bakım km'si geçersiz");
    if (serviceIntervalKm === false || serviceIntervalKm === 0) return setError('Bakım aralığı geçersiz');
    // yönetici kaydedince personel ekleme işareti de kalkar
    const { lastServiceKm: _a, serviceIntervalKm: _b, addedBy: _c, addedByName: _d, addedNotified: _e, ...rest } = vehicle ?? ({} as Partial<Vehicle>);
    setBusy(true);
    try {
      await (renaming && onRename ? (v: Vehicle) => onRename(vehicle!.plateNorm, v) : onSave)({
        ...rest,
        ...(lastServiceKm !== null ? { lastServiceKm } : {}),
        ...(serviceIntervalKm !== null ? { serviceIntervalKm } : {}),
        plateNorm, plate: formatPlate(plateNorm), ownerName: ownerName.trim(), ownerPhone: ownerPhone.trim(),
        washDays: vehicle?.washDays ?? [], note: note.trim(),
        active: vehicle?.active ?? true, createdDate: vehicle?.createdDate ?? today, deactivatedDate: vehicle?.deactivatedDate ?? null,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message || 'Kaydedilemedi');
    } finally { setBusy(false); }
  }

  return (
    <form onSubmit={submit}>
      <label>Plaka
        <input value={plate} onChange={(e) => { setPlate(e.target.value); setError(''); }} disabled={!!vehicle && !onRename}
          placeholder="34 ABC 123" autoCapitalize="characters" autoComplete="off" />
      </label>
      {plate && isValidPlate(plateNorm) && (!vehicle || plateNorm !== vehicle.plateNorm) && <div className="muted">Kaydedilecek: <span className="plate">{formatPlate(plateNorm)}</span></div>}
      <label>Sahibi / sorumlusu<input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} /></label>
      <label>Telefon<input type="tel" value={ownerPhone} onChange={(e) => setOwnerPhone(e.target.value)} placeholder="05xx xxx xx xx" /></label>
      <label>Son bakım km'si<input inputMode="numeric" value={serviceKm} onChange={(e) => { setServiceKm(e.target.value); setError(''); }} placeholder="Boşsa bakım takibi yapılmaz" /></label>
      <label>Bu araca özel bakım aralığı (km)<input inputMode="numeric" value={intervalKm} onChange={(e) => { setIntervalKm(e.target.value); setError(''); }} placeholder="Boşsa ayarlardaki aralık" /></label>
      <label>Not<input value={note} onChange={(e) => setNote(e.target.value)} /></label>
      {error && <p className="error" role="alert">{error}</p>}
      <button className="btn primary block" disabled={busy}>Kaydet</button>
    </form>
  );
}
