const PLATE_RE = /^(0[1-9]|[1-7][0-9]|8[01])([A-ZÇĞİÖŞÜ]{1,3})(\d{2,4})$/;

export function normalizePlate(input: string): string {
  return input.toLocaleUpperCase('tr-TR').replace(/[^0-9A-ZÇĞİÖŞÜ]/g, '');
}

export function isValidPlate(plateNorm: string): boolean {
  return PLATE_RE.test(plateNorm);
}

export function formatPlate(plateNorm: string): string {
  const m = PLATE_RE.exec(plateNorm);
  return m ? `${m[1]} ${m[2]} ${m[3]}` : plateNorm;
}
