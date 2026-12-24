import { useState, type FormEvent } from 'react';
import { formatPlate, isActiveOn, isExpected, isInService, normalizePlate } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
import { Modal } from '../Modal';

/** Yanlış plakaya girilen yıkamayı doğru plakaya taşır (yıkayan, km, kontrol ve fotoğraf korunur) */
export function FixPlateSheet({ from, date, vehicles, washed, onMove, onClose }: {
  from: string; date: string; vehicles: Vehicle[]; washed: Set<string>;
  onMove: (to: Vehicle) => Promise<void>; onClose: () => void;
}) {
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const to = normalizePlate(text);
    const v = vehicles.find((x) => x.plateNorm === to);
    if (!to) return setErr('Doğru plakayı yazın.');
    if (to === from) return setErr('Bu zaten aynı plaka.');
    if (!v) return setErr('Bu plaka kayıtlı değil.');
    if (washed.has(to)) return setErr('Bu araç bu hafta zaten yıkandı olarak işaretli.');
    if (isActiveOn(v, date) && isInService(v, date)) return setErr('Bu araç serviste.');
    if (!isExpected(v, date)) return setErr('Bu araç pasif.');
    setBusy(true);
    try { await onMove(v); } catch (x) { setErr(x instanceof Error && x.message ? x.message : 'Düzeltilemedi, tekrar deneyin.'); setBusy(false); }
  }

  return (
    <Modal title="Plakayı düzelt" onClose={onClose}>
      <p className="muted">{`Yanlış girilen: ${formatPlate(from)}. Yıkama kaydı, km, kontroller ve fotoğraf doğru plakaya taşınır.`}</p>
      <form onSubmit={submit}>
        <label>Doğru plaka<input value={text} autoCapitalize="characters" autoComplete="off"
          onChange={(e) => { setText(e.target.value); setErr(''); }} /></label>
        {err && <p className="notice" role="alert">{err}</p>}
        <button className="btn primary block" disabled={busy}>Düzelt</button>
      </form>
    </Modal>
  );
}
