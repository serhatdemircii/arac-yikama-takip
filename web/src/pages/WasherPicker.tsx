import { useLocal, useStore, useWashers } from '../data/StoreContext';

/** Tablet: işaretlemelerde kullanılacak "şu an yıkayan" kişi. Seçim cihazda hatırlanır. */
export function WasherPicker() {
  const store = useStore();
  const local = useLocal();
  const washers = useWashers().filter((w) => w.active);
  if (!local) return null;
  if (washers.length === 0) {
    return <p className="notice">Personel eklenmemiş. Yönetici, Ayarlar → Personel bölümünden ekler.</p>;
  }
  return (
    <label className="washer-picker">Yıkayan
      <select value={local.currentWasher ?? ''} onChange={(e) => store.setCurrentWasher!(e.target.value || null)}>
        <option value="">Seçin…</option>
        {washers.map((w) => <option key={w.uid} value={w.uid}>{w.name}</option>)}
      </select>
    </label>
  );
}
