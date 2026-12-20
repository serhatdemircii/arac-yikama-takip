/**
 * Gösterge fotoğrafından okunan metinde kilometreyi bulur.
 * "85.400" ve "85 400" gibi binlik ayraçlı yazımlar birleştirilir; saat, sıcaklık, günlük km gibi
 * kısa sayılar elensin diye en uzun sayı seçilir. 7 haneden uzunsa (yanlış okuma) null döner.
 */
export function extractKm(text: string): number | null {
  const found = text.match(/\d{1,3}(?:[. \u00a0\u202f]\d{3}(?!\d))+|\d+/g) ?? [];
  const nums = found.map((t) => t.replace(/\D/g, '')).filter((d) => d.length <= 7);
  if (!nums.length) return null;
  const best = nums.reduce((a, b) => (b.length > a.length ? b : a));
  return Number(best);
}
