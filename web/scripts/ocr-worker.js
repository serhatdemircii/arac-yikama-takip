// Tesseract işçisinin önüne konan sarmalayıcı. Dil verisi bazı barındırma yerlerinde .gz olarak
// sunulamadığı için base64 metin (eng.traineddata.b64.txt) olarak yayınlanır; işçinin .gz isteği
// burada yakalanıp o dosyadan çözülerek döndürülür.
const realFetch = self.fetch.bind(self);
self.fetch = async (input, init) => {
  const url = String(input);
  if (!url.endsWith('/eng.traineddata.gz')) return realFetch(input, init);
  const resp = await realFetch(url.replace(/eng\.traineddata\.gz$/, 'eng.traineddata.b64.txt'), init);
  if (!resp.ok) return resp;
  const bin = atob((await resp.text()).trim());
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Response(bytes);
};
importScripts('worker.min.js');
