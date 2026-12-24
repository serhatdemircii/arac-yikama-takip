import { useState, type FormEvent } from 'react';
import { formatPlate, isActiveOn, isExpected, isInService, isValidPlate, normalizePlate } from '@ayt/shared';
import type { Vehicle } from '@ayt/shared';
import { Modal } from '../Modal';

/** Yanlış plakaya girilen yıkamayı doğru plakaya taşır (yıkayan, km, kontrol ve fotoğraf korunur) */
export function FixPlateSheet({ from, date, vehicles, washed, onMove, onRenameVehicle, onClose }: {
  from: string; date: string; vehicles: Vehicle[]; washed: Set<string>;
  onMove: (to: Vehicle) => Promise<void>; onClose: () => void;
  /** Yalnız yetkili: doğru plaka kayıtlı değilse aracın kendi plakası değiştirilir (tüm yıkamaları taşınır) */
  onRenameVehicle?: (to: string) => Promise<void>;
}) {
  const [renameTo, setRenameTo] = useState('');
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const to = normalizePlate(text);
    const v = vehicles.find((x) => x.plateNorm === to);
    if (!to) return setErr('Doğru plakayı yazın.');
    if (to === from) return setErr(`Kutuya ${formatPlate(from)} yerine aracın doğru plakasını yazın.`);
    if (!v && onRenameVehicle && isValidPlate(to)) return setRenameTo(to);
    if (!v) return setErr('Bu plaka kayıtlı değil.');
    if (washed.has(to)) return setErr('Bu araç bu hafta zaten yıkandı olarak işaretli.');
    if (isActiveOn(v, date) && isInService(v, date)) return setErr('Bu araç serviste.');
    if (!isExpected(v, date)) return setErr('Bu araç pasif.');
    setBusy(true);
    try { await onMove(v); } catch (x) { setErr(x instanceof Error && x.message ? x.message : 'Düzeltilemedi, tekrar deneyin.'); setBusy(false); }
  }

  return (
    <Modal title="Plakayı düzelt" onClose={onClose}>
      <p className="muted">{`Şu anki plaka: ${formatPlate(from)}. Doğru plakayı yazın; yıkama kaydı, km, kontroller ve fotoğraf doğru plakaya taşınır.`}</p>
      <form onSubmit={submit}>
        <label>Doğru plaka<input value={text} autoCapitalize="characters" autoComplete="off"
          onChange={(e) => { setText(e.target.value); setErr(''); setRenameTo(''); }} placeholder="Doğru plakayı yazın" /></label>
        {err && <p className="notice" role="alert">{err}</p>}
        {renameTo && onRenameVehicle ? (
          <div role="alert">
            <p className="notice">{`${formatPlate(renameTo)} kayıtlı değil. Araç sisteme yanlış plakayla girildiyse plakasını değiştirin; bu aracın tüm yıkamaları ve fotoğrafları da yeni plakaya taşınır.`}</p>
            <button type="button" className="btn primary block" disabled={busy} onClick={async () => {
              setBusy(true);
              try { await onRenameVehicle(renameTo); } catch (x) { setErr(x instanceof Error && x.message ? x.message : 'Değiştirilemedi, tekrar deneyin.'); setBusy(false); }
            }}>{`Aracın plakasını ${formatPlate(renameTo)} yap`}</button>
          </div>
        ) : <button className="btn primary block" disabled={busy}>Düzelt</button>}
      </form>
    </Modal>
  );
}
