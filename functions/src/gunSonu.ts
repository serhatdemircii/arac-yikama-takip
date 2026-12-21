// Gün sonu bildirimi: GitHub'ın zamanlanmış iş akışı (gun-sonu.yml) bunu yarım saatte bir çalıştırır.
// Kartsız (Spark) Firebase'de Cloud Functions olmadığı için zamanlayıcı GitHub'dadır.
import { cert, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { getAuth } from 'firebase-admin/auth';
import { runPhoneChanges } from './telDegisim';
import { runEndOfDay } from './endOfDay';
import { runServiceCheck } from './serviceCheck';
import { runNewVehicleCheck } from './newVehicles';
import { runPhotoCleanup } from './photoCleanup';

export interface ServiceAccount { project_id: string; client_email?: string; private_key?: string }

/** Gizli yoksa null; bozuksa içeriği sızdırmadan hata verir. */
export function parseServiceAccount(raw: string | undefined): ServiceAccount | null {
  if (!raw?.trim()) return null;
  let sa: unknown;
  try { sa = JSON.parse(raw); } catch { throw new Error('FIREBASE_SERVICE_ACCOUNT geçersiz: Firebase\'den indirilen JSON dosyasının tamamını yapıştırın.'); }
  if (!sa || typeof sa !== 'object' || typeof (sa as ServiceAccount).project_id !== 'string') {
    throw new Error('FIREBASE_SERVICE_ACCOUNT içinde project_id yok: yanlış dosya eklenmiş.');
  }
  return sa as ServiceAccount;
}

export async function main(): Promise<void> {
  const sa = parseServiceAccount(process.env.FIREBASE_SERVICE_ACCOUNT);
  if (!sa) {
    console.log('FIREBASE_SERVICE_ACCOUNT gizli anahtarı yok: gün sonu bildirimi atlandı.');
    return;
  }
  initializeApp({ credential: cert(sa as Parameters<typeof cert>[0]), projectId: sa.project_id });
  const tel = await runPhoneChanges(getFirestore(), getAuth());
  if (tel.done || tel.failed) console.log(`Telefon değişikliği: ${tel.done} uygulandı, ${tel.failed} yapılamadı.`);
  const result = await runEndOfDay(getFirestore(), getMessaging(), new Date());
  console.log({ not_yet: 'Bildirim saati henüz gelmedi.', already_sent: 'Bugünün bildirimi zaten gönderildi.', sent: 'Gün sonu özeti kaydedildi ve bildirim gönderildi.' }[result]);
  const bakim = await runServiceCheck(getFirestore(), getMessaging(), new Date());
  const yeni = await runNewVehicleCheck(getFirestore(), getMessaging());
  if (yeni.notified) console.log(`Yeni araç bildirimi gönderildi (${yeni.notified} araç).`);
  const foto = await runPhotoCleanup(getFirestore(), new Date());
  if (foto.deleted) console.log(`Saklama süresi dolan ${foto.deleted} yıkama fotoğrafı silindi.`);
  console.log(bakim.notified ? `Bakım uyarısı gönderildi (${bakim.notified} araç).` : 'Bakım uyarısı gerektiren araç yok.');
}
