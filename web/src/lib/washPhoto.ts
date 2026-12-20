// Yıkama fotoğrafı: kanıt için yeterli, veritabanında az yer tutacak şekilde küçültülür (≈60–100 KB JPEG).
const LIMIT = 240_000; // kural sınırı 250 000 karakter
const PREFIX = /^data:image\/jpeg;base64,/;

function readAsDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(new Error('Fotoğraf okunamadı'));
    r.readAsDataURL(b);
  });
}

export async function washPhoto(file: Blob): Promise<string> {
  if (typeof createImageBitmap === 'function' && typeof document !== 'undefined') {
    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions);
    try {
      for (const [max, q] of [[960, 0.6], [720, 0.5], [540, 0.45]] as const) {
        const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
        const c = document.createElement('canvas');
        c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
        c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
        const out = c.toDataURL('image/jpeg', q);
        if (PREFIX.test(out) && out.length < LIMIT) return out;
      }
    } finally { bmp.close(); }
    throw new Error('Fotoğraf çok büyük; tekrar çekin.');
  }
  const out = await readAsDataUrl(file); // tarayıcı küçültemiyorsa (test ortamı) olduğu gibi
  if (!PREFIX.test(out) || out.length >= LIMIT) throw new Error('Fotoğraf işlenemedi; tekrar çekin.');
  return out;
}
