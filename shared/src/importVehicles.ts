import { formatPlate, isValidPlate, normalizePlate } from './plate';
import type { Vehicle, Weekday } from './types';

/** Türkçe karakterleri ASCII'ye indirip küçük harf yapar: "Yıkama Günü" → "yikama gunu" */
export function foldTr(s: string): string {
  return s.toLocaleLowerCase('tr-TR')
    .replace(/ı/g, 'i').replace(/ğ/g, 'g').replace(/ü/g, 'u')
    .replace(/ş/g, 's').replace(/ö/g, 'o').replace(/ç/g, 'c')
    .trim();
}

const DAY_NAMES: Record<string, Weekday> = {
  pazar: 0, paz: 0,
  pazartesi: 1, pzt: 1, pts: 1,
  sali: 2, sal: 2,
  carsamba: 3, crs: 3, car: 3, crsb: 3,
  persembe: 4, prs: 4, per: 4,
  cuma: 5, cum: 5,
  cumartesi: 6, cmt: 6, cts: 6,
};

export const WEEKDAY_LABELS = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'] as const;
export const WEEKDAY_SHORT = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'] as const;

export function parseWashDays(text: string): Weekday[] | null {
  const parts = foldTr(text).split(/[\s,;/.+-]+/).filter(Boolean);
  if (parts.length === 0) return null;
  const days = new Set<Weekday>();
  for (const p of parts) {
    const d = DAY_NAMES[p];
    if (d === undefined) return null;
    days.add(d);
  }
  return [...days].sort((a, b) => a - b);
}

// Başlıklar esnek okunur ("Araç Plakası", "Kullanıcı İsmi", "Sorumlu" ...): ilk eşleşen sütun alınır
const COLUMNS: Record<'plate' | 'owner' | 'phone' | 'days' | 'note', RegExp> = {
  plate: /plaka/,
  owner: /sahib|sahip|kullanici|sorumlu|ad soyad|adi soyadi|isim|^ad$/,
  phone: /telefon|^tel|gsm|cep/,
  days: /gun/,
  note: /^not|aciklama/,
};

function readRow(row: Record<string, unknown>) {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(row)) out[foldTr(k)] = v === null || v === undefined ? '' : String(v).trim();
  const get = (re: RegExp) => { const k = Object.keys(out).find((x) => re.test(x)); return k ? out[k] : ''; };
  return {
    plate: get(COLUMNS.plate), owner: get(COLUMNS.owner), phone: get(COLUMNS.phone),
    days: get(COLUMNS.days), note: get(COLUMNS.note),
  };
}

export function parseVehicleRows(
  rows: Record<string, unknown>[], existing: Set<string>, today: string,
): { vehicles: Vehicle[]; errors: { row: number; message: string }[] } {
  const vehicles: Vehicle[] = [];
  const errors: { row: number; message: string }[] = [];
  const seen = new Set<string>();
  rows.forEach((raw, i) => {
    const row = i + 2;
    const r = readRow(raw);
    if (!r.plate && !r.owner && !r.days) return;
    const plateNorm = normalizePlate(r.plate);
    if (!isValidPlate(plateNorm)) return void errors.push({ row, message: `Geçersiz plaka: ${r.plate}` });
    const plate = formatPlate(plateNorm);
    if (existing.has(plateNorm)) return void errors.push({ row, message: `Bu plaka zaten kayıtlı: ${plate}` });
    if (seen.has(plateNorm)) return void errors.push({ row, message: `Yinelenen plaka: ${plate}` });
    // gün boşsa günü belirsiz araç (yönetici o gün atar ya da istendiğinde yıkanır)
    const washDays = r.days ? parseWashDays(r.days) : [];
    if (!washDays) return void errors.push({ row, message: `Yıkama günü okunamadı: ${r.days}` });
    seen.add(plateNorm);
    vehicles.push({
      plateNorm, plate, ownerName: r.owner, ownerPhone: r.phone, washDays, note: r.note,
      active: true, createdDate: today, deactivatedDate: null,
    });
  });
  return { vehicles, errors };
}
