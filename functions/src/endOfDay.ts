import { FieldValue, type Firestore, Timestamp } from 'firebase-admin/firestore';
import type { Messaging } from 'firebase-admin/messaging';
import { istanbulDate, istanbulTime, weekStart } from '../../shared/src/schedule';
import { summarizeDay } from '../../shared/src/reports';
import type { Vehicle, Visit } from '../../shared/src/types';
import { DEFAULT_NOTIFY_TIME, NOTIFY_TITLE, notificationBody } from '../../shared/src/notify';

export type Messenger = Pick<Messaging, 'sendEachForMulticast'>;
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
    // haftalık özet: pazartesiden bugüne kadarki yıkamalar
    db.collection('visits').where('date', '>=', weekStart(date)).where('date', '<=', date).get(),
  ]);
  const vehicles = vehiclesSnap.docs.map((d) => d.data() as Vehicle);
  const visits = visitsSnap.docs.map((d) => {
    const v = d.data();
    return { ...v, markedAt: (v.markedAt as Timestamp).toDate() } as Visit;
  });
  const summary = summarizeDay(vehicles, { date, holiday: dayData?.holiday === true }, visits);

  await dayRef.set({ summary, notifiedAt: FieldValue.serverTimestamp() }, { merge: true });
  if (summary.holiday || summary.expected === 0) return 'sent';

  await sendToAdmins(db, messaging, { title: NOTIFY_TITLE, body: notificationBody(summary) }, { url: `/gun/${date}` });
  return 'sent';
}

/** Yöneticilerin telefonlarına gönderir; geçersiz jetonları siler. Jeton yoksa bir şey yapmaz. */
export async function sendToAdmins(db: Firestore, messaging: Messenger, notification: { title: string; body: string }, data: Record<string, string>): Promise<void> {
  const admins = await db.collection('users').where('role', '==', 'admin').get();
  const owners = new Map<string, string>();
  for (const u of admins.docs) for (const t of (u.data().fcmTokens ?? []) as string[]) owners.set(t, u.id);
  const tokens = [...owners.keys()];
  if (tokens.length === 0) return;
  const res = await messaging.sendEachForMulticast({ tokens, notification, data });
  await Promise.all(res.responses.map((r, i) => {
    if (r.success || r.error?.code !== 'messaging/registration-token-not-registered') return null;
    return db.doc(`users/${owners.get(tokens[i])}`).update({ fcmTokens: FieldValue.arrayRemove(tokens[i]) });
  }));
}
