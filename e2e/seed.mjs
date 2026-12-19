// Emülatöre örnek veri yükler: 1 yetkili, 1 personel, 100 araç (yıkama günü bugün).
import { initializeApp, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';

export async function seed() {
  if (getApps().length === 0) initializeApp({ projectId: 'demo-ayt' });
  const auth = getAuth();
  const db = getFirestore();
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Istanbul' }).format(new Date());
  const weekday = new Date(`${today}T12:00:00Z`).getUTCDay();
  for (const [uid, email, name, role] of [['admin1', 'yetkili@ornek.com', 'Test Yetkili', 'admin'], ['staff1', 'personel@ornek.com', 'Test Personel', 'staff']]) {
    await auth.createUser({ uid, email, password: 'gizli123', displayName: name }).catch(() => {});
    await db.doc(`users/${uid}`).set({ name, role, fcmTokens: [] });
    await db.doc(`washers/${uid}`).set({ name, active: true });
  }
  const batch = db.batch();
  for (let i = 0; i < 100; i++) {
    const n = String(100 + i);
    const plateNorm = `34TE${n}`;
    batch.set(db.doc(`vehicles/${plateNorm}`), {
      plateNorm, plate: `34 TE ${n}`, ownerName: `Sahip ${i}`, ownerPhone: '', note: '', washDays: [weekday],
      active: true, createdDate: '2026-01-01', deactivatedDate: null,
    });
  }
  await batch.commit();
  return { today, db };
}
