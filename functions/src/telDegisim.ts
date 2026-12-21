// Telefon (giriş numarası) değişikliği: yönetici uygulamadan telDegisim/{uid} isteği yazar,
// gün sonu görevi (yarım saatte bir) giriş hesabını ve kullanıcı kaydını günceller.
// Depo herkese açık olduğundan numaralar günlüğe yazılmaz.
import type { Firestore } from 'firebase-admin/firestore';
import type { Auth } from 'firebase-admin/auth';
import { loginEmail, normalizePhone } from '../../shared/src/phoneLogin';

export async function runPhoneChanges(db: Firestore, auth: Auth): Promise<{ done: number; failed: number }> {
  const snap = await db.collection('telDegisim').get();
  let done = 0; let failed = 0;
  for (const d of snap.docs) {
    const r = d.data();
    if (r.error) { failed++; continue; } // yönetici yeniden kaydedince hata silinir
    const phone = typeof r.phone === 'string' ? normalizePhone(r.phone) : null;
    const user = await auth.getUser(d.id).catch(() => null);
    if (!phone || !user) { await d.ref.delete(); continue; }
    const email = loginEmail(phone)!;
    const other = await auth.getUserByEmail(email).catch(() => null);
    if (other && other.uid !== d.id) {
      await d.ref.update({ error: 'Bu numara başka bir hesapta kayıtlı.' });
      failed++;
      continue;
    }
    try {
      await auth.updateUser(d.id, { email });
      await db.doc(`users/${d.id}`).set({ phone }, { merge: true });
      await d.ref.delete();
      done++;
    } catch {
      await d.ref.update({ error: 'Numara değiştirilemedi, tekrar deneyin.' });
      failed++;
    }
  }
  return { done, failed };
}
