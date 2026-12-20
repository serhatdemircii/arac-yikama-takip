// Bakım uyarısı: son günlerin yıkamalarında okunan km'ye bakar, bakımı yaklaşan/gelen araçları
// yöneticilere bildirir. Gün sonu işiyle aynı GitHub zamanlanmış işinde çalışır.
import { FieldValue, type Firestore } from 'firebase-admin/firestore';
import { addDays, dayKeyOf, istanbulDate } from '../../shared/src/schedule';
import { DEFAULT_SERVICE_INTERVAL_KM, DEFAULT_SERVICE_WARN_KM, serviceMessage, serviceStatus, shouldNotify } from '../../shared/src/service';
import type { Vehicle } from '../../shared/src/types';
import { type Messenger, sendToAdmins } from './endOfDay';

const num = (x: unknown, d: number) => (typeof x === 'number' && x > 0 ? x : d);

export async function runServiceCheck(db: Firestore, messaging: Messenger, now: Date): Promise<{ notified: number }> {
  const s = (await db.doc('settings/app').get()).data();
  const cfg = { intervalKm: num(s?.serviceIntervalKm, DEFAULT_SERVICE_INTERVAL_KM), warnKm: num(s?.serviceWarnKm, DEFAULT_SERVICE_WARN_KM) };
  const since = dayKeyOf(addDays(istanbulDate(now), -7));
  const [vehiclesSnap, visitsSnap, bakimSnap] = await Promise.all([
    db.collection('vehicles').get(),
    db.collection('visits').where('dayKey', '>=', since).get(),
    db.collection('bakim').get(),
  ]);
  const prev = new Map(bakimSnap.docs.map((d) => [d.id, d.data()]));
  const recent = new Map<string, number>();
  for (const d of visitsSnap.docs) {
    const { plateNorm, km } = d.data();
    if (typeof km === 'number') recent.set(plateNorm, Math.max(recent.get(plateNorm) ?? 0, km));
  }

  const messages: string[] = [];
  const writes: Promise<unknown>[] = [];
  for (const d of vehiclesSnap.docs) {
    const v = d.data() as Vehicle;
    const old = prev.get(v.plateNorm);
    const oldKm = typeof old?.km === 'number' ? old.km : null;
    const km = recent.has(v.plateNorm) ? Math.max(oldKm ?? 0, recent.get(v.plateNorm)!) : oldKm;
    const update: Record<string, unknown> = {};
    if (km !== null && km !== oldKm) update.km = km;
    const st = serviceStatus(v, km, cfg);
    if (v.active && shouldNotify(old?.notified, st)) {
      messages.push(serviceMessage(v.plate, st));
      update.notified = { nextKm: st.nextKm, level: st.state };
    } else if ((st.state === 'ok' || st.state === 'none') && old?.notified) {
      update.notified = FieldValue.delete();
    }
    if (Object.keys(update).length) writes.push(db.doc(`bakim/${v.plateNorm}`).set(update, { merge: true }));
  }
  await Promise.all(writes);
  if (messages.length) await sendToAdmins(db, messaging, { title: 'Bakım uyarısı', body: messages.join('\n') }, { url: '/araclar' });
  return { notified: messages.length };
}
