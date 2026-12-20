// Yeni APK'yı ve sürüm bilgisini Firebase Hosting'e koyar; uygulama açılınca buradan
// "yeni sürüm var mı" diye bakar. Kullanım:
//   FIREBASE_SERVICE_ACCOUNT='<json>' node scripts/apk-yayinla.mjs YikamaTakip.apk <versionCode> <versionName>
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { cert } from 'firebase-admin/app';

const [apkPath, code, name] = process.argv.slice(2);
if (!apkPath || !/^\d+$/.test(code ?? '') || !name) { console.error('Kullanım: apk-yayinla.mjs <apk> <versionCode> <versionName>'); process.exit(1); }
let sa;
try { sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT ?? ''); } catch { console.error('FIREBASE_SERVICE_ACCOUNT geçersiz.'); process.exit(1); }
const site = sa.project_id;
const { access_token: token } = await cert(sa).getAccessToken();
const API = 'https://firebasehosting.googleapis.com/v1beta1';

async function call(method, url, body, raw) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': raw ? 'application/octet-stream' : 'application/json' },
    body: raw ?? (body ? JSON.stringify(body) : undefined),
  });
  const text = await res.text();
  // GitHub gizli değerin satırlarını ({, } gibi) maskeler: ileti tek satır ve köşeli parantezsiz yazılır
  if (!res.ok) throw new Error(`${method} ${url.replace(API, '')} → ${res.status} ${text.replace(/[{}]/g, ' ').replace(/\s+/g, ' ').slice(0, 600)}`);
  return text ? JSON.parse(text) : {};
}

const base = `https://${site}.web.app`;
const files = {
  '/apk/YikamaTakip.apk': readFileSync(apkPath),
  '/apk/surum.json': Buffer.from(JSON.stringify({ versionCode: Number(code), versionName: name, url: `${base}/apk/YikamaTakip.apk?v=${code}` })),
  '/index.html': Buffer.from('<!doctype html><meta charset="utf-8"><title>Yıkama Takip</title><p>Yıkama Takip uygulaması: <a href="/apk/YikamaTakip.apk">YikamaTakip.apk</a></p>'),
};
const gz = Object.fromEntries(Object.entries(files).map(([p, b]) => [p, gzipSync(b, { level: 9 })]));
const hashes = Object.fromEntries(Object.entries(gz).map(([p, b]) => [p, createHash('sha256').update(b).digest('hex')]));

const version = await call('POST', `${API}/sites/${site}/versions`, {
  config: { headers: [{ glob: '/apk/surum.json', headers: { 'Cache-Control': 'no-cache', 'Access-Control-Allow-Origin': '*' } }] },
});
const pop = await call('POST', `${API}/${version.name}:populateFiles`, { files: hashes });
for (const h of pop.uploadRequiredHashes ?? []) {
  const p = Object.keys(hashes).find((k) => hashes[k] === h);
  await call('POST', `${pop.uploadUrl}/${h}`, null, gz[p]);
}
await call('PATCH', `${API}/${version.name}?update_mask=status`, { status: 'FINALIZED' });
await call('POST', `${API}/sites/${site}/releases?versionName=${version.name}`, {});
console.log(`Güncelleme yayınlandı: sürüm ${name} → ${base}/apk/surum.json`);
