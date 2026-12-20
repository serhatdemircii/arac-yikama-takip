// Personel şifresini unutursa: GitHub → Actions → "Şifre sıfırla" iş akışı bunu çalıştırır,
// yeni geçici şifreyi iş akışının özet sayfasına yazar.
import { randomInt } from 'node:crypto';
import { cert, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { loginEmail } from '../../shared/src/phoneLogin';
import { parseServiceAccount } from './gunSonu';

export function resetTarget(input: string): string {
  const email = loginEmail(input);
  if (!email) throw new Error('Telefon numarası geçersiz.');
  return email;
}

export const tempPassword = (): string => String(randomInt(0, 1_000_000)).padStart(6, '0');

export async function main(phone: string): Promise<string> {
  const sa = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!sa) throw new Error('FIREBASE_SERVICE_ACCOUNT gizli anahtarı yok.');
  initializeApp({ credential: cert(sa as Parameters<typeof cert>[0]), projectId: sa.project_id });
  const email = resetTarget(phone);
  const user = await getAuth().getUserByEmail(email).catch(() => { throw new Error('Bu numarayla açılmış hesap yok.'); });
  const password = tempPassword();
  await getAuth().updateUser(user.uid, { password });
  return password;
}
