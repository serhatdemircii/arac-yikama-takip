/** Cihazda (internetsiz) plaka/km okuma. Dosyalar uygulamayla birlikte `ocr/` altından yüklenir. */
import { extractPlates } from '@ayt/shared';
import { binarize, readWithPasses } from './ocrPasses';

type Worker = {
  recognize(img: Blob): Promise<{ data: { text: string } }>;
  setParameters(p: Record<string, string>): Promise<unknown>;
};
let worker: Promise<Worker> | null = null;

function local(path: string): string {
  return new URL(`ocr/${path}`, new URL(import.meta.env.BASE_URL, document.baseURI)).href;
}

export async function ocrInBrowser(image: Blob): Promise<string> {
  if (!worker) {
    worker = (async () => {
      const { createWorker, OEM, PSM } = await import('tesseract.js');
      const w = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: local('ocr-worker.js'),
        corePath: local(''),
        langPath: local(''),
        workerBlobURL: false,
      });
      await w.setParameters({
        tessedit_char_whitelist: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 ',
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
      });
      return w as unknown as Worker;
    })();
    worker.catch(() => { worker = null; });
  }
  const w = await worker;
  // Okuma ayarı: 11 = dağınık yazı (fotoğrafta plaka bir köşede olabilir), 6 = tek blok
  const read = (img: Blob | Promise<Blob>, psm: '6' | '11') => async () => {
    await w.setParameters({ tessedit_pageseg_mode: psm });
    return (await w.recognize(await img)).data.text;
  };
  let bw: Promise<Blob> | null = null;
  const blackWhite = () => (bw ??= typeof createImageBitmap === 'function' ? binarize(image) : Promise.resolve(image));
  // plaka bulununca durulur; km okumasında hepsi denenir ve metinler birleştirilir
  return readWithPasses([
    read(image, '11'),
    async () => read(await blackWhite(), '11')(),
    async () => read(await blackWhite(), '6')(),
    read(image, '6'),
  ], (t) => extractPlates(t).length > 0);
}
