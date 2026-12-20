import { initializeApp, type FirebaseOptions } from 'firebase/app';
import { connectAuthEmulator, getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'firebase/auth';
import {
  arrayRemove, arrayUnion, collection, connectFirestoreEmulator, doc, getDoc, getDocs, getFirestore, onSnapshot, query,
  serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch, type Firestore,
} from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { dayKeyOf, DEFAULT_CHECKLIST, DEFAULT_NOTIFY_TIME, reactivate } from '@ayt/shared';
import type { DayInfo, Role, Vehicle, Visit } from '@ayt/shared';
import type { DataStore, Settings, WashDetails, WasherRef } from './store';
import { blobToBase64 } from '../lib/image';
import { enableFcmPush, rememberToken, savedToken } from '../lib/push';

const toVisit = (d: Record<string, unknown>): Visit => ({
  ...(typeof d.washedBy === 'string' ? { washedBy: d.washedBy, washedByName: String(d.washedByName ?? '') } : {}),
  ...(typeof d.km === 'number' ? { km: d.km } : {}),
  ...(Array.isArray(d.checks) ? { checks: d.checks.map(String) } : {}),
  date: d.date as string, dayKey: d.dayKey as number, plateNorm: d.plateNorm as string, markedBy: d.markedBy as string,
  markedAt: d.markedAt instanceof Timestamp ? d.markedAt.toDate() : new Date(),
});

function chunks<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}

export function createFirebaseStore(config: FirebaseOptions, opts: { emulators?: boolean; vapidKey?: string } = {}): DataStore {
  const app = initializeApp(config);
  const auth = getAuth(app);
  const db: Firestore = getFirestore(app);
  const functions = getFunctions(app, 'europe-west1');
  if (opts.emulators) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
    connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  }

  async function writeVisit(date: string, plateNorm: string, uid: string, add: boolean, washer?: WasherRef, details?: WashDetails) {
    const b = writeBatch(db);
    const ref = doc(db, 'visits', `${date}_${plateNorm}`);
    const w = washer ? { washedBy: washer.uid, washedByName: washer.name } : {};
    const d = details ? { km: details.km, checks: details.checks } : {};
    if (add) b.set(ref, { date, dayKey: dayKeyOf(date), plateNorm, markedBy: uid, markedAt: serverTimestamp(), ...w, ...d });
    else b.delete(ref);
    b.set(doc(collection(db, 'audit')), { at: serverTimestamp(), by: uid, action: add ? 'visit_add' : 'visit_remove', date, plateNorm });
    await b.commit();
  }

  return {
    kind: 'firebase',
    now: () => new Date(),

    onAuth(cb) {
      let unsubUser: (() => void) | null = null;
      const unsubAuth = onAuthStateChanged(auth, (u) => {
        unsubUser?.();
        unsubUser = null;
        if (!u) return cb(null);
        unsubUser = onSnapshot(doc(db, 'users', u.uid), (s) => {
          const d = s.data();
          cb(d ? { uid: u.uid, name: d.name, role: d.role, email: u.email ?? undefined } : null);
        }, () => cb(null));
      });
      return () => { unsubUser?.(); unsubAuth(); };
    },
    async signIn(email, password) {
      try { await signInWithEmailAndPassword(auth, email, password); }
      catch { throw new Error('E-posta veya şifre hatalı.'); }
    },
    async signOut() {
      // bu cihazın jetonu çıkış yapan kullanıcıdan kaldırılır; sonra giren kişi onun bildirimlerini almaz
      const token = savedToken();
      const uid = auth.currentUser?.uid;
      if (token && uid) await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(token) }).catch(() => {});
      rememberToken(null);
      await signOut(auth);
    },

    watchVehicles: (cb) => onSnapshot(collection(db, 'vehicles'), (s) => cb(s.docs.map((d) => d.data() as Vehicle))),
    saveVehicle: (v) => setDoc(doc(db, 'vehicles', v.plateNorm), v),
    deactivateVehicle: (p, today) => updateDoc(doc(db, 'vehicles', p), { active: false, deactivatedDate: today }),
    async reactivateVehicle(p, today) {
      const ref = doc(db, 'vehicles', p);
      const v = (await getDoc(ref)).data() as Vehicle | undefined;
      if (v) await setDoc(ref, reactivate(v, today));
    },
    async importVehicles(vs) {
      for (const part of chunks(vs, 400)) {
        const b = writeBatch(db);
        part.forEach((v) => b.set(doc(db, 'vehicles', v.plateNorm), v));
        await b.commit();
      }
    },

    watchVisits: (date, cb) => onSnapshot(query(collection(db, 'visits'), where('date', '==', date)),
      (s) => cb(s.docs.map((d) => toVisit(d.data())))),
    watchDay: (date, cb) => onSnapshot(doc(db, 'days', date), (s) => cb({ date, holiday: s.data()?.holiday === true })),
    markArrived: (date, p, uid, washer, details) => writeVisit(date, p, uid, true, washer, details),
    async setWasher(date, p, washer, uid) {
      const b = writeBatch(db);
      b.update(doc(db, 'visits', `${date}_${p}`), { washedBy: washer.uid, washedByName: washer.name });
      b.set(doc(collection(db, 'audit')), { at: serverTimestamp(), by: uid, action: 'washer_change', date, plateNorm: p, washedBy: washer.uid });
      await b.commit();
    },
    watchWashers: (cb) => onSnapshot(collection(db, 'washers'),
      (s) => cb(s.docs.map((d) => ({ uid: d.id, name: d.data().name as string, active: d.data().active !== false })))),
    unmarkArrived: (date, p, uid) => writeVisit(date, p, uid, false),
    async loadRange(from, to) {
      const [vs, ds] = await Promise.all([
        getDocs(query(collection(db, 'visits'), where('date', '>=', from), where('date', '<=', to))),
        getDocs(query(collection(db, 'days'), where('holiday', '==', true))),
      ]);
      const days: DayInfo[] = ds.docs.map((d) => ({ date: d.id, holiday: true })).filter((d) => d.date >= from && d.date <= to);
      return { visits: vs.docs.map((d) => toVisit(d.data())), days };
    },

    watchSettings: (cb) => onSnapshot(doc(db, 'settings', 'app'),
      (s) => cb({
        notifyTime: (s.data()?.notifyTime as string) ?? DEFAULT_NOTIFY_TIME,
        checklist: Array.isArray(s.data()?.checklist) ? (s.data()!.checklist as string[]) : [...DEFAULT_CHECKLIST],
      })),
    saveSettings: (s: Partial<Settings>) => setDoc(doc(db, 'settings', 'app'), s, { merge: true }),
    async setHoliday(date, holiday) {
      const ref = doc(db, 'days', date);
      const exists = (await getDoc(ref)).exists();
      if (exists) await updateDoc(ref, { holiday });
      else await setDoc(ref, { holiday });
    },
    async listHolidays() {
      const s = await getDocs(query(collection(db, 'days'), where('holiday', '==', true)));
      return s.docs.map((d) => d.id).sort();
    },

    async listUsers() {
      const s = await getDocs(collection(db, 'users'));
      return s.docs.map((d) => ({ uid: d.id, name: d.data().name, role: d.data().role as Role }));
    },
    async createUser(input) {
      try { await httpsCallable(functions, 'createUser')(input); }
      catch (e) { throw new Error((e as Error).message || 'Kullanıcı oluşturulamadı.'); }
    },
    async setRole(uid, role) { await httpsCallable(functions, 'setRole')({ uid, role }); },

    async readPlate(image) {
      const res = await httpsCallable<{ image: string }, { text: string }>(functions, 'readPlate')({ image: await blobToBase64(image) });
      return res.data.text;
    },

    async enablePush(uid) {
      const token = await enableFcmPush(app, opts.vapidKey);
      await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) });
    },
    async refreshPush(uid) {
      if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
      const old = savedToken();
      const token = await enableFcmPush(app, opts.vapidKey, false);
      if (token !== old || !old) {
        await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayUnion(token) });
        if (old && old !== token) await updateDoc(doc(db, 'users', uid), { fcmTokens: arrayRemove(old) });
      }
    },
  };
}
