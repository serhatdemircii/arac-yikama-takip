// Personelin okuma ekranından eklediği araçları yöneticiye bildirir (gün sonu işiyle yarım saatte bir).
import type { Firestore } from 'firebase-admin/firestore';
import { type Messenger, sendToAdmins } from './endOfDay';

export async function runNewVehicleCheck(db: Firestore, messaging: Messenger): Promise<{ notified: number }> {
  const snap = await db.collection('vehicles').where('addedNotified', '==', false).get();
  if (snap.empty) return { notified: 0 };
  const lines = snap.docs.map((d) => `${d.data().plate} (${d.data().addedByName ?? 'personel'})`);
  await Promise.all(snap.docs.map((d) => d.ref.update({ addedNotified: true })));
  await sendToAdmins(db, messaging, { title: 'Yeni araç eklendi', body: lines.join('\n') }, { url: '/araclar' });
  return { notified: lines.length };
}
