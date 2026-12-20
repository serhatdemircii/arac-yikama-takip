// Şifre unutulursa: yönetici yeni şifreyi GitHub'da YENI_SIFRE gizlisine yazar, sonra
// Actions → "Şifre sıfırla" iş akışını telefon numarasıyla çalıştırır. Depo herkese açık
// olduğu için şifre hiçbir sayfaya yazılmaz.
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { loginEmail } from '../../shared/src/phoneLogin';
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

export async function main(phone: string): Promise<void> {
  const sa = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!sa) throw new Error('FIREBASE_SERVICE_ACCOUNT gizli anahtarı yok.');
  const password = checkNewPassword(process.env.YENI_SIFRE);
  initializeApp({ credential: cert(sa as Parameters<typeof cert>[0]), projectId: sa.project_id });
  const user = await getAuth().getUserByEmail(resetTarget(phone)).catch(() => { throw new Error('Bu numarayla açılmış hesap yok.'); });
  await getAuth().updateUser(user.uid, { password });
}
