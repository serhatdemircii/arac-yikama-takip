// Yıkama fotoğraflarını saklama süresi (varsayılan 90 gün) dolunca siler; gün sonu işiyle çalışır.
import type { Firestore } from 'firebase-admin/firestore';
import { addDays, dayKeyOf, istanbulDate } from '../../shared/src/schedule';

export const DEFAULT_PHOTO_RETENTION_DAYS = 90;

export async function runPhotoCleanup(db: Firestore, now: Date): Promise<{ deleted: number }> {
  const raw = (await db.doc('settings/app').get()).data()?.photoRetentionDays;
  const days = typeof raw === 'number' && raw >= 7 && raw <= 365 ? raw : DEFAULT_PHOTO_RETENTION_DAYS;
  const cutoff = dayKeyOf(addDays(istanbulDate(now), -days));
  let deleted = 0;
  for (;;) {
    const snap = await db.collection('fotolar').where('dayKey', '<', cutoff).limit(300).get();
    if (snap.empty) return { deleted };
    const b = db.batch();
    for (const d of snap.docs) b.delete(d.ref);
    await b.commit();
    deleted += snap.size;
  }
}
