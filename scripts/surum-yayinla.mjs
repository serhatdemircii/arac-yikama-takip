// Yeni APK'nın sürüm bilgisini Firestore'a (meta/surum) yazar. Telefonlardaki uygulama açılınca
// buna bakar; daha yeniyse "Yeni sürüm var — Güncelle" der ve APK'yı GitHub sürüm sayfasından indirir.
// Kullanım: FIREBASE_SERVICE_ACCOUNT='<json>' node scripts/surum-yayinla.mjs <versionCode> <versionName> <apkUrl>
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const [code, name, url] = process.argv.slice(2);
if (!/^\d+$/.test(code ?? '') || !name || !url?.startsWith('https://')) {
  console.error('Kullanım: surum-yayinla.mjs <versionCode> <versionName> <https://…apk>'); process.exit(1);
}
const emulator = !!process.env.FIRESTORE_EMULATOR_HOST;
let sa = null;
if (!emulator) {
  try { sa = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT ?? ''); } catch { console.error('FIREBASE_SERVICE_ACCOUNT geçersiz.'); process.exit(1); }
}
initializeApp(sa ? { credential: cert(sa), projectId: sa.project_id } : { projectId: process.env.GCLOUD_PROJECT });
await getFirestore().doc('meta/surum').set({ versionCode: Number(code), versionName: name, url, at: new Date() });
console.log(`Uygulama içi güncelleme yayınlandı: sürüm ${name}`);
process.exit(0);
