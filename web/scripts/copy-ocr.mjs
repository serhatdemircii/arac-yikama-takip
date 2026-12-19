// Demo için tarayıcıda plaka okuyucu (Tesseract) dosyalarını public/ocr altına kopyalar.
// Dosyalar uygulamayla birlikte sunulur; dış bir adrese istek atılmaz.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const out = new URL('../public/ocr/', import.meta.url).pathname;
mkdirSync(out, { recursive: true });
const tess = dirname(require.resolve('tesseract.js/package.json'));
const core = dirname(require.resolve('tesseract.js-core/package.json'));
const eng = dirname(require.resolve('@tesseract.js-data/eng/package.json'));
cpSync(join(tess, 'dist/worker.min.js'), join(out, 'worker.min.js'));
cpSync(new URL('./ocr-worker.js', import.meta.url).pathname, join(out, 'ocr-worker.js'));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) {
  cpSync(join(core, f), join(out, f));
}
// Dil verisi base64 metin olarak yazılır: bazı barındırma yerleri .gz dosyası sunmuyor.
rmSync(join(out, 'eng.traineddata.gz'), { force: true });
writeFileSync(join(out, 'eng.traineddata.b64.txt'), readFileSync(join(eng, '4.0.0_best_int/eng.traineddata.gz')).toString('base64'));
console.log('OCR dosyaları kopyalandı:', out);
