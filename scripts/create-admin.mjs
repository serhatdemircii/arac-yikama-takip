// İlk yetkili kullanıcıyı oluşturur (normalde gerek yok: uygulamadaki "İlk kurulum" düğmesi aynı işi yapar).
// Kullanım: GOOGLE_APPLICATION_CREDENTIALS=servis-hesabi.json npm run create-admin -- <e-posta> <şifre> <ad soyad>
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

const [email, password, ...nameParts] = process.argv.slice(2);
const name = nameParts.join(' ');
if (!email || !password || !name) {
  console.error('Kullanım: npm run create-admin -- <e-posta> <şifre> <ad soyad>');
  process.exit(1);
}
const projectId = process.env.GCLOUD_PROJECT ?? process.env.FIREBASE_PROJECT ?? undefined;
initializeApp(process.env.FIREBASE_AUTH_EMULATOR_HOST ? { projectId } : { credential: applicationDefault(), projectId });
const user = await getAuth().createUser({ email, password, displayName: name });
await getFirestore().doc(`users/${user.uid}`).set({ name, role: 'admin', fcmTokens: [] });
await getFirestore().doc(`washers/${user.uid}`).set({ name, active: true });
// Uygulamadaki ilk kurulum düğmesi bir daha görünmesin
await getFirestore().doc('meta/setup').create({ admin: user.uid, at: new Date() }).catch(() => {});
console.log(`Yetkili oluşturuldu: ${email} (${user.uid})`);
process.exit(0);
