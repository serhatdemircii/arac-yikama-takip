import { isValidPlate, normalizePlate } from './plate';
import type { Vehicle } from './types';

// Görüntüden yazı okuyucuların sık karıştırdığı karakterler
const TO_DIGIT: Record<string, string> = { O: '0', D: '0', Q: '0', I: '1', L: '1', Z: '2', S: '5', B: '8', G: '6', T: '7' };
const TO_LETTER: Record<string, string> = { '0': 'O', '1': 'I', '2': 'Z', '5': 'S', '8': 'B', '6': 'G' };

const digits = (s: string) => [...s].map((c) => (/\d/.test(c) ? c : TO_DIGIT[c] ?? '?')).join('');
const letters = (s: string) => [...s].map((c) => (/[A-Z]/.test(c) ? c : TO_LETTER[c] ?? '?')).join('');

/** Bir parçalamaya göre düzeltilmiş plaka; düzeltilemezse null. Harf bölümünde en az bir gerçek harf olmalı. */
function repairSplit(p: string, l: string, d: string): string | null {
  if (p.length !== 2 || l.length < 1 || l.length > 3 || d.length < 2 || d.length > 4) return null;
  if (!/[A-Z]/.test(l)) return null;
  const out = digits(p) + letters(l) + digits(d);
  return !out.includes('?') && isValidPlate(out) ? out : null;
}

/** Bir aday metin için olası düzeltilmiş plakalar. `cuts` verilirse bölüm sınırları onlara uymalı. */
function repairs(raw: string, cuts?: number[]): string[] {
  const out = new Set<string>();
  for (let a = 2; a <= 2; a++) {
    for (let b = a + 1; b <= Math.min(a + 3, raw.length - 2); b++) {
      if (cuts && cuts.length === 2 && (cuts[0] !== a || cuts[1] !== b)) continue;
      if (cuts && cuts.length === 1 && cuts[0] !== a && cuts[0] !== b) continue;
      const r = repairSplit(raw.slice(0, a), raw.slice(a, b), raw.slice(b));
      if (r) out.add(r);
    }
  }
  return [...out];
}

interface Candidate { raw: string; fixes: string[] }

function candidates(text: string): Candidate[] {
  const tokens = text.split(/\s+/).map(normalizePlate).map((t) => t.replace(/^TR(?=\d)/, '')).filter((t) => t && t !== 'TR');
  const found: Candidate[] = [];
  const seen = new Set<string>();
  const consider = (parts: string[]) => {
    const raw = parts.join('');
    if (raw.length < 5 || raw.length > 9 || seen.has(raw)) return;
    const n = parts.length;
    const cuts: number[] = [];
    let pos = 0;
    for (const p of parts.slice(0, -1)) { pos += p.length; cuts.push(pos); }
    const valid = isValidPlate(raw) && (n === 1 || repairs(raw, cuts).includes(raw));
    const fixes = repairs(raw, n === 1 ? undefined : cuts);
    if (valid || fixes.length) { seen.add(raw); found.push({ raw, fixes: valid ? [raw, ...fixes.filter((f) => f !== raw)] : fixes }); }
  };
  for (let i = 0; i < tokens.length; i++) {
    for (let n = 1; n <= 3 && i + n <= tokens.length; n++) {
      const parts = tokens.slice(i, i + n);
      consider(parts);
      // plaka kenarı / TR şeridi baştaki ilk karaktere fazladan harf ya da rakam ekleyebilir
      const first = parts[0];
      if (n > 1 && first.length >= 3 && first.length <= 4) consider([first.slice(-2), ...parts.slice(1)]);
      if (n === 1 && first.length >= 6) consider([first.slice(1)]);
    }
  }
  // olduğu gibi geçerli olanlar önce
  return [...found.filter((c) => isValidPlate(c.raw)), ...found.filter((c) => !isValidPlate(c.raw))];
}

/** Okunan metinden plaka adayları (normalize, okunduğu hâliyle). */
export function extractPlates(text: string): string[] {
  return candidates(text).map((c) => c.raw);
}

function distance1(a: string, b: string): boolean {
  if (a === b) return false;
  if (a.length === b.length) return [...a].filter((c, i) => c !== b[i]).length === 1;
  const [s, l] = a.length < b.length ? [a, b] : [b, a];
  if (l.length - s.length !== 1) return false;
  for (let i = 0; i < l.length; i++) if (l.slice(0, i) + l.slice(i + 1) === s) return true;
  return false;
}

export interface PlateMatch { vehicle: Vehicle | null; plate: string | null; near: Vehicle[] }

/** Adayları araçlarla eşleştirir: önce bugün beklenenler, sonra tüm kayıtlı araçlar. */
export function matchPlate(cands: string[], expected: Vehicle[], all: Vehicle[]): PlateMatch {
  if (cands.length === 0) return { vehicle: null, plate: null, near: [] };
  const forms = cands.map((raw) => (isValidPlate(raw) ? [raw, ...repairs(raw).filter((r) => r !== raw)] : repairs(raw)));
  const flat = forms.flat();
  for (const pool of [expected, all]) {
    for (const f of flat) {
      const v = pool.find((x) => x.plateNorm === f);
      if (v) return { vehicle: v, plate: v.plateNorm, near: [] };
    }
  }
  const plate = flat[0] ?? cands[0];
  const near = expected.filter((v) => flat.some((f) => distance1(f, v.plateNorm))).slice(0, 3);
  return { vehicle: null, plate, near };
}
