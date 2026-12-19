// Türk plakalarında yalnızca Latin harfleri kullanılır (Ç, Ğ, İ, Ö, Ş, Ü yok).
const PLATE_RE = /^(0[1-9]|[1-7][0-9]|8[01])([A-Z]{1,3})(\d{2,4})$/;
const FOLD: Record<string, string> = { İ: 'I', I: 'I', Ç: 'C', Ğ: 'G', Ö: 'O', Ş: 'S', Ü: 'U' };

export function normalizePlate(input: string): string {
  return input
    .replace(/ı/g, 'I').replace(/i/g, 'I') // Türkçe klavyede "i" → "İ" olmasın
    .toUpperCase()
    .replace(/[İÇĞÖŞÜ]/g, (c) => FOLD[c])
    .replace(/[^0-9A-Z]/g, '');
}

export function isValidPlate(plateNorm: string): boolean {
  return PLATE_RE.test(plateNorm);
}

export function formatPlate(plateNorm: string): string {
  const m = PLATE_RE.exec(plateNorm);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : plateNorm;
}
