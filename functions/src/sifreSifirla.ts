// Şifre unutulursa: yönetici yeni şifreyi GitHub'da YENI_SIFRE gizlisine yazar, sonra
// Actions → "Şifre sıfırla" iş akışını telefon numarasıyla çalıştırır. Depo herkese açık
// olduğu için şifre hiçbir sayfaya yazılmaz.
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { PHONE_LOGIN_DOMAIN, loginEmail, normalizePhone } from '../../shared/src/phoneLogin';
import { parseServiceAccount } from './gunSonu';

export function resetTarget(input: string): string {
  const email = loginEmail(input);
  if (!email) throw new Error('Telefon numarası geçersiz.');
  return email;
}

export function checkNewPassword(raw: string | undefined): string {
  const p = raw?.trim() ?? '';
  if (!p) throw new Error('YENI_SIFRE gizlisi yok: önce Settings → Secrets → Actions içine yeni şifreyi ekleyin.');
  if (p.length < 6) throw new Error('Yeni şifre en az 6 karakter olmalı.');
  return p;
}

// Telefonla giriş gelmeden önce e-postayla açılan yönetici hesabı: numaraya bağlanacak olanı seçer.
export function pickAdminToBind(admins: { uid: string; email?: string }[]): string {
  const old = admins.filter((a) => !a.email?.endsWith(`@${PHONE_LOGIN_DOMAIN}`));
  if (old.length === 0) throw new Error('Bu numarayla açılmış hesap yok, e-postayla açılmış yönetici hesabı bulunamadı.');
  if (old.length > 1) throw new Error('E-postayla açılmış birden çok yönetici var; hangisi olduğu seçilemedi.');
  return old[0].uid;
}

// "Yönetici hesabı" işaretliyse numaraya bağlanacak hesap: tek yönetici varsa o; hiç yönetici
// kaydı yoksa (ilk kurulum yarım kaldıysa) ilk kurulumda açılan hesap; birden çoksa e-postayla açılmış olan.
export function chooseAdmin(admins: { uid: string; email?: string }[], setupUid: string | null): { uid: string; needsDoc: boolean } {
  if (admins.length === 1) return { uid: admins[0].uid, needsDoc: false };
  if (admins.length > 1) return { uid: pickAdminToBind(admins), needsDoc: false };
  if (setupUid) return { uid: setupUid, needsDoc: true };
  throw new Error('Yönetici hesabı bulunamadı. Uygulamada "İlk kurulum" ile yeniden yönetici oluşturabilirsiniz.');
}

export async function main(phone: string, bindAdmin = false): Promise<void> {
  const sa = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!sa) throw new Error('FIREBASE_SERVICE_ACCOUNT gizli anahtarı yok.');
  const password = checkNewPassword(process.env.YENI_SIFRE);
  if (!getApps().some((a) => a.name === '[DEFAULT]')) initializeApp({ credential: cert(sa as Parameters<typeof cert>[0]), projectId: sa.project_id });
  const email = resetTarget(phone);
  const user = await getAuth().getUserByEmail(email).catch(() => null);
  if (user) { await getAuth().updateUser(user.uid, { password }); return; }
  if (!bindAdmin) throw new Error('Bu numarayla açılmış hesap yok. Yöneticiyseniz "yönetici hesabı" kutusunu işaretleyip tekrar çalıştırın.');
  const snap = await getFirestore().collection('users').where('role', '==', 'admin').get();
  const admins = await Promise.all(snap.docs.map(async (d) => ({ uid: d.id, email: (await getAuth().getUser(d.id).catch(() => null))?.email })));
  const setup = (await getFirestore().doc('meta/setup').get()).data()?.admin as string | undefined;
  const setupUid = setup && (await getAuth().getUser(setup).catch(() => null)) ? setup : null;
  const { uid, needsDoc } = chooseAdmin(admins, setupUid);
  const acct = await getAuth().updateUser(uid, { email, password });
  const ref = getFirestore().doc(`users/${uid}`);
  if (needsDoc) await ref.set({ name: acct.displayName || 'Yönetici', role: 'admin', fcmTokens: [], phone: normalizePhone(phone) }, { merge: true });
  else await ref.update({ phone: normalizePhone(phone) });
}
