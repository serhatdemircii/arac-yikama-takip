// Demo için tarayıcıda plaka okuyucu (Tesseract) dosyalarını public/ocr altına kopyalar.
// Dosyalar uygulamayla birlikte sunulur; dış bir adrese istek atılmaz.
import { cpSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const out = new URL('../public/ocr/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const tess = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(require.resolve('tesseract.js-core/package.json'));
const eng = dirname(require.resolve('@tesseract.js-data/eng/package.json'));
cpSync(join(tess, 'dist/worker.min.js'), join(out, 'worker.min.js'));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  cpSync(join(core, f), join(out, f));
}
cpSync(join(eng, '4.0.0_best_int/eng.traineddata.gz'), join(out, 'eng.traineddata.gz'));
console.log('OCR dosyaları kopyalandı:', out);
