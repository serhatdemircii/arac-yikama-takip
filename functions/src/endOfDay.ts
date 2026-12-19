import { FieldValue, type Firestore, Timestamp } from 'firebase-admin/firestore';
import type { Messaging } from 'firebase-admin/messaging';
import { istanbulDate, istanbulTime } from '../../shared/src/schedule';
import { summarizeDay } from '../../shared/src/reports';
import type { DaySummary, Vehicle, Visit } from '../../shared/src/types';

export type Messenger = Pick<Messaging, 'sendEachForMulticast'>;
export const DEFAULT_NOTIFY_TIME = '18:00';

export function notificationBody(s: DaySummary): string {
  const missing = s.expected - s.arrived;
  return missing === 0
    ? `Bugün tüm araçlar geldi (${s.expected}/${s.expected}).`
    : `Bugün ${missing} araç yıkamaya gelmedi (${s.arrived}/${s.expected} geldi).`;
}

export async function runEndOfDay(db: Firestore, messaging: Messenger, now: Date): Promise<'not_yet' | 'already_sent' | 'sent'> {
  const date = istanbulDate(now);
  const settings = (await db.doc('settings/app').get()).data();
  const notifyTime: string = settings?.notifyTime ?? DEFAULT_NOTIFY_TIME;
  if (istanbulTime(now) < notifyTime) return 'not_yet';

  const dayRef = db.doc(`days/${date}`);
  const dayData = (await dayRef.get()).data();
  if (dayData?.notifiedAt) return 'already_sent';

  const [vehiclesSnap, visitsSnap] = await Promise.all([
    db.collection('vehicles').get(),
    db.collection('visits').where('date', '==', date).get(),
  ]);
  const vehicles = vehiclesSnap.docs.map((d) => d.data() as Vehicle);
  const visits = visitsSnap.docs.map((d) => {
    const v = d.data();
    return { ...v, markedAt: (v.markedAt as Timestamp).toDate() } as Visit;
  });
  const summary = summarizeDay(vehicles, { date, holiday: dayData?.holiday === true }, visits);

  await dayRef.set({ summary, notifiedAt: FieldValue.serverTimestamp() }, { merge: true });
  if (summary.holiday || summary.expected === 0) return 'sent';

  const admins = await db.collection('users').where('role', '==', 'admin').get();
  const owners = new Map<string, string>();
  for (const u of admins.docs) for (const t of (u.data().fcmTokens ?? []) as string[]) owners.set(t, u.id);
  const tokens = [...owners.keys()];
  if (tokens.length === 0) return 'sent';

  const res = await messaging.sendEachForMulticast({
    tokens,
    notification: { title: 'Yıkama günü özeti', body: notificationBody(summary) },
    data: { url: `/gun/${date}` },
  });
  await Promise.all(res.responses.map((r, i) => {
    if (r.success || r.error?.code !== 'messaging/registration-token-not-registered') return null;
    return db.doc(`users/${owners.get(tokens[i])}`).update({ fcmTokens: FieldValue.arrayRemove(tokens[i]) });
  }));
  return 'sent';
}
