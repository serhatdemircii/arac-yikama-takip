// Kurum logosu: yüklenen resim tarayıcıda küçültülüp veritabanına metin (data URL) olarak konur.
export const LOGO_MAX = 512;
const LIMIT = 280_000; // kural sınırı 300 000 karakter

/** En uzun kenar max'ı geçmeyecek şekilde oranı koruyarak küçültür (büyütmez) */
export function fitSize(w: number, h: number, max: number): { w: number; h: number } {
  const s = Math.min(1, max / Math.max(w, h));
  return { w: Math.round(w * s), h: Math.round(h * s) };
}

export async function shrinkImage(file: Blob): Promise<string> {
  const bmp = await createImageBitmap(file);
  try {
    for (const max of [LOGO_MAX, 384, 256]) {
      const { w, h } = fitSize(bmp.width, bmp.height, max);
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d')!.drawImage(bmp, 0, 0, w, h);
      for (const out of [c.toDataURL('image/png'), c.toDataURL('image/webp', 0.9)]) {
        if (out.length < LIMIT && /^data:image\/(png|webp);base64,/.test(out)) return out;
      }
    }
  } finally { bmp.close(); }
  throw new Error('Logo çok büyük; daha küçük bir resim seçin.');
}
