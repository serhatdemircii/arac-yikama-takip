import { initializeApp, getApps } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';
import type { Messenger } from '../src/endOfDay';

if (getApps().length === 0) initializeApp({ projectId: 'demo-ayt' });
export const db = getFirestore();
export const auth = getAuth();

export async function clearAll() {
  for (const c of ['vehicles', 'visits', 'days', 'users', 'settings', 'audit', 'washers', 'bakim', 'fotolar']) {
    const snap = await db.collection(c).get();
    await Promise.all(snap.docs.map((d) => d.ref.delete()));
  }
}

export function fakeMessenger(badTokens: string[] = []) {
  const calls: { tokens: string[]; notification?: { title?: string; body?: string }; data?: Record<string, string> }[] = [];
  const m: Messenger & { calls: typeof calls } = {
    calls,
    async sendEachForMulticast(msg) {
      calls.push({ tokens: msg.tokens, notification: msg.notification, data: msg.data });
      const responses = msg.tokens.map((t) => badTokens.includes(t)
        ? { success: false, error: { code: 'messaging/registration-token-not-registered' } }
        : { success: true });
      return { responses, successCount: 0, failureCount: 0 } as never;
    },
  };
  return m;
}

export const vehicle = (plateNorm: string, washDays: number[]) => ({
  plateNorm, plate: plateNorm, ownerName: 'X', ownerPhone: '', note: '', washDays,
  active: true, createdDate: '2026-01-01', deactivatedDate: null,
});
export const visit = (date: string, plateNorm: string) => ({
  date, dayKey: Number(date.replaceAll('-', '')), plateNorm, markedAt: Timestamp.now(), markedBy: 'u',
});
