/** Demo için tarayıcıda plaka okuma. Dosyalar uygulamayla birlikte `ocr/` altından yüklenir. */
type Worker = { recognize(img: Blob): Promise<{ data: { text: string } }> };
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
        tessedit_pageseg_mode: PSM.AUTO,
      });
      return w as unknown as Worker;
    })();
    worker.catch(() => { worker = null; });
  }
  const w = await worker;
  const { data } = await w.recognize(image);
  return data.text;
}
