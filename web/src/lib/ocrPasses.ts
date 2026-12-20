/**
 * Plaka/km fotoğrafları için okuma yardımcıları.
 * Tek bir okuma ayarı her fotoğrafta işe yaramadığından birkaç deneme sırayla yapılır;
 * aranan şey bulununca durulur.
 */

/** Denemeleri sırayla çalıştırır; `accept` ilk kabul ettiği metni döner. Hiçbiri kabul edilmezse hepsini birleştirir. */
export async function readWithPasses(passes: (() => Promise<string>)[], accept: (text: string) => boolean): Promise<string> {
  const texts: string[] = [];
  let lastError: unknown = null;
  for (const pass of passes) {
    try {
      const t = await pass();
      if (accept(t)) return t;
      if (t.trim()) texts.push(t.trim());
    } catch (e) { lastError = e; }
  }
  if (!texts.length && lastError) throw lastError;
  return texts.join('\n');
}

/** Gri tonlu piksellerden siyah/beyaz ayrımı için en iyi eşik (Otsu yöntemi) */
export function otsuThreshold(gray: Uint8Array | Uint8ClampedArray): number {
  const hist = new Array<number>(256).fill(0);
  for (const g of gray) hist[g]++;
  const total = gray.length;
  let sum = 0;
  for (let i = 0; i < 256; i++) sum += i * hist[i];
  let sumB = 0; let wB = 0; let best = 0; let bestT = 127;
  for (let t = 0; t < 256; t++) {
    wB += hist[t];
    if (!wB) continue;
    const wF = total - wB;
    if (!wF) break;
    sumB += t * hist[t];
    const mB = sumB / wB; const mF = (sum - sumB) / wF;
    const between = wB * wF * (mB - mF) ** 2;
    if (between > best) { best = between; bestT = t; }
  }
  return bestT;
}

/** Fotoğrafı siyah-beyaza çevirir ve kenarına beyaz boşluk ekler (okuyucu kenara dayalı yazıyı zor okur) */
export async function binarize(image: Blob, pad = 40): Promise<Blob> {
  const bmp = await createImageBitmap(image);
  const w = bmp.width + pad * 2; const h = bmp.height + pad * 2;
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h);
  ctx.drawImage(bmp, pad, pad);
  bmp.close?.();
  const data = ctx.getImageData(0, 0, w, h);
  const px = data.data;
  const gray = new Uint8Array(w * h);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) gray[j] = (px[i] * 299 + px[i + 1] * 587 + px[i + 2] * 114) / 1000;
  const t = otsuThreshold(gray);
  for (let i = 0, j = 0; i < px.length; i += 4, j++) { const v = gray[j] > t ? 255 : 0; px[i] = px[i + 1] = px[i + 2] = v; }
  ctx.putImageData(data, 0, 0);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('görüntü hazırlanamadı'))), 'image/png'));
}
